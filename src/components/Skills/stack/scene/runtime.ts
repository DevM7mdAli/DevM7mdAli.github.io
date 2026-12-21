import type { StackModel } from "../model";
import { buildLayout, type StackLayout } from "./layout";
import { focusForProgress, tourStart } from "./camera";

/**
 * The stack's live state, shared by the DOM overlay (React) and the WebGL
 * scene (the frame loop). Plain TypeScript with no three.js import, so it
 * ships with the eagerly loaded part of the section.
 *
 * Per-frame values (clock, camera focus, spotlight set, node screen
 * positions) are plain fields the frame loop reads and writes. The few
 * things React renders (selection, caption) go through a tiny external
 * store, so React re-renders only when one of them flips.
 */

/** Seconds each project stays spotlit during the idle tour. */
export const TOUR_INTERVAL = 3.8;
/** Hover grace: how long a card outlives the pointer leaving its node. */
const LINGER_MS = 600;

export type SelectSource = "pointer" | "focus" | "keyboard" | "tap";

export type StackUi = {
  /** Tool whose card is showing. */
  selectedId: string | null;
  /** Clicked or tapped: stays until cleared, ignores hover. */
  pinned: boolean;
  source: SelectSource | null;
  /** One project singled out from the card (chip hover / focus). */
  soloId: string | null;
  /** Project the caption names: the solo one, else the tour's. */
  captionId: string | null;
};

const EMPTY_UI: StackUi = {
  selectedId: null,
  pinned: false,
  source: null,
  soloId: null,
  captionId: null,
};

export class StackRuntime {
  model: StackModel;
  layout: StackLayout;

  /** Scroll progress through the stage, 0..1. Set by the React side. */
  progress: () => number = () => 0;

  // ── Clock ──────────────────────────────────────────────────────────
  /** Seconds of rendered time (pauses while the stage is off screen). */
  time = 0;
  /** `time` at which the intro started; -1 until the stage is first in view. */
  introAt = -1;
  /** Set when the stage is far enough into view for the intro to play. */
  armed = false;
  /** Set by the scene once it has built and rendered a frame. */
  ready = false;

  // ── Camera ─────────────────────────────────────────────────────────
  /** Damped fractional layer index the camera looks at. */
  focus = Number.NaN;
  /**
   * Orbit clock: like `time`, but slows almost to a stop while a tool is
   * selected, so the node under the pointer doesn't drift out from under it.
   */
  orbit = 0;
  private orbitRate = 1;
  /** Keyboard focus on a tool pulls the camera to its layer. */
  keyboardLayer: number | null = null;

  // ── Spotlight ──────────────────────────────────────────────────────
  /** Project ids currently lit. Rebuilt only when its inputs change. */
  spot = new Set<string>();
  private spotKey = "";
  private tourIdx = -1;
  private tourAt = Number.NEGATIVE_INFINITY;
  private tourProject: string | null = null;

  /** prefers-contrast: more. The scene and labels lift their floors. */
  highContrast = false;

  // ── Overlay ────────────────────────────────────────────────────────
  readonly toolEls = new Map<string, HTMLElement>();
  readonly layerEls: (HTMLElement | null)[] = [];
  /** The caption's vertical band in stage px (measured on resize, not per frame). */
  captionBand = { top: 0, bottom: 0 };
  /** Per node: screen x, y (CSS px in the stage) and whether it can be picked. */
  screen = new Float32Array(0);

  private ui: StackUi = EMPTY_UI;
  private readonly listeners = new Set<() => void>();
  private linger = 0;

  constructor(model: StackModel) {
    this.model = model;
    this.layout = buildLayout(model);
    this.screen = new Float32Array(this.layout.nodes.length * 3);
  }

  get introTime() {
    return this.introAt < 0 ? -1 : this.time - this.introAt;
  }

  setModel(model: StackModel) {
    if (model === this.model) return;
    this.model = model;
    this.layout = buildLayout(model);
    this.screen = new Float32Array(this.layout.nodes.length * 3);
    const ui = this.ui;
    if (ui.selectedId && !this.layout.nodeById.has(ui.selectedId)) this.clear();
    if (this.tourIdx >= this.layout.tour.length) this.tourIdx = -1;
    this.spotKey = "";
  }

  // ── React store ────────────────────────────────────────────────────
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getUi = () => this.ui;

  private patch(next: Partial<StackUi>) {
    const merged = { ...this.ui, ...next };
    merged.captionId =
      merged.soloId ?? (merged.selectedId ? null : this.tourProject);
    const prev = this.ui;
    if (
      merged.selectedId === prev.selectedId &&
      merged.pinned === prev.pinned &&
      merged.source === prev.source &&
      merged.soloId === prev.soloId &&
      merged.captionId === prev.captionId
    )
      return;
    this.ui = merged;
    for (const fn of this.listeners) fn();
  }

  // ── Frame ──────────────────────────────────────────────────────────
  /** Advance the clock, camera focus, tour and spotlight. Call once per frame. */
  tick(dt: number) {
    this.time += dt;
    if (this.armed && this.ready && this.introAt < 0) {
      this.introAt = this.time;
      // First tour stop as soon as the intro allows it.
      this.tourAt = Number.NEGATIVE_INFINITY;
    }

    const engaged = !!(this.ui.selectedId || this.ui.soloId);
    this.orbitRate +=
      ((engaged ? 0.08 : 1) - this.orbitRate) * (1 - Math.exp(-dt * 2.5));
    this.orbit += dt * this.orbitRate;

    const count = this.layout.layerCount;
    const target =
      this.keyboardLayer ?? focusForProgress(this.progress(), count);
    if (Number.isNaN(this.focus)) this.focus = target;
    else this.focus += (target - this.focus) * (1 - Math.exp(-dt * 3.2));

    // Idle tour: one project every TOUR_INTERVAL while nobody is exploring.
    const ui = this.ui;
    const idle = !ui.selectedId && !ui.soloId;
    const tour = this.layout.tour;
    if (
      idle &&
      tour.length &&
      this.introAt >= 0 &&
      this.introTime >= tourStart(count)
    ) {
      if (this.tourIdx < 0 || this.time - this.tourAt >= TOUR_INTERVAL) {
        this.tourIdx = (this.tourIdx + 1) % tour.length;
        this.tourAt = this.time;
        this.tourProject = tour[this.tourIdx];
        this.patch({});
      }
    } else if (!idle && this.tourProject) {
      this.tourProject = null;
      this.patch({});
    }

    const key = `${ui.soloId ?? ""}|${ui.selectedId ?? ""}|${this.tourProject ?? ""}`;
    if (key !== this.spotKey) {
      this.spotKey = key;
      this.spot.clear();
      if (ui.soloId) this.spot.add(ui.soloId);
      else if (ui.selectedId) {
        const tool = this.model.tools.get(ui.selectedId);
        for (const p of tool?.projects ?? []) this.spot.add(p.id);
      } else if (this.tourProject) this.spot.add(this.tourProject);
    }
  }

  // ── Interaction ────────────────────────────────────────────────────
  get selectedId() {
    return this.ui.selectedId;
  }

  /** Nearest pickable node within `radius` px of (x, y) in stage px. */
  pick(x: number, y: number, radius: number): string | null {
    const s = this.screen;
    let best = -1;
    let bestD = radius * radius;
    for (let i = 0; i < this.layout.nodes.length; i++) {
      if (!s[i * 3 + 2]) continue;
      const dx = s[i * 3] - x;
      const dy = s[i * 3 + 1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best < 0 ? null : this.layout.nodes[best].id;
  }

  private select(id: string, source: SelectSource, pinned: boolean) {
    this.cancelLinger();
    const node = this.layout.nodes[this.layout.nodeById.get(id) ?? -1];
    this.keyboardLayer = source === "keyboard" && node ? node.layer : null;
    this.patch({
      selectedId: id,
      source,
      pinned,
      soloId: this.ui.selectedId === id ? this.ui.soloId : null,
    });
  }

  /** Mouse hover over a node (or nothing). Pinned cards ignore hover. */
  hover(id: string | null) {
    const ui = this.ui;
    if (ui.pinned) return;
    if (id) {
      if (id !== ui.selectedId || ui.source !== "pointer")
        this.select(id, "pointer", false);
      else this.cancelLinger();
    } else if (ui.selectedId && ui.source === "pointer") this.scheduleLinger();
  }

  /** The pointer is over the card: keep it. */
  holdCard() {
    this.cancelLinger();
  }

  focusTool(id: string, keyboard: boolean) {
    const ui = this.ui;
    if (ui.pinned && ui.selectedId === id) return;
    this.select(id, keyboard ? "keyboard" : "focus", false);
  }

  /** Focus left the overlay for somewhere outside the stage. */
  blurOut() {
    const s = this.ui.source;
    if (s === "focus" || s === "keyboard") this.clear();
  }

  togglePin(id: string, source: SelectSource) {
    const ui = this.ui;
    if (ui.pinned && ui.selectedId === id) this.clear();
    else this.select(id, source, true);
  }

  setSolo(projectId: string | null) {
    if (projectId === this.ui.soloId) return;
    if (projectId) this.cancelLinger();
    this.patch({ soloId: projectId });
  }

  /** Pointer left the stage: back to the tour, unless the keyboard is driving. */
  leaveStage() {
    const s = this.ui.source;
    if (s === "focus" || s === "keyboard") return;
    if (this.ui.selectedId || this.ui.soloId) this.clear();
  }

  clear() {
    this.cancelLinger();
    this.keyboardLayer = null;
    // Resume the tour shortly, not a full interval later.
    this.tourAt = this.time - TOUR_INTERVAL + 0.7;
    this.patch({ selectedId: null, pinned: false, source: null, soloId: null });
  }

  private scheduleLinger() {
    if (this.linger) return;
    this.linger = window.setTimeout(() => {
      this.linger = 0;
      const ui = this.ui;
      if (!ui.pinned && ui.source === "pointer") this.clear();
    }, LINGER_MS);
  }

  private cancelLinger() {
    if (!this.linger) return;
    window.clearTimeout(this.linger);
    this.linger = 0;
  }

  dispose() {
    this.cancelLinger();
    this.listeners.clear();
  }
}
