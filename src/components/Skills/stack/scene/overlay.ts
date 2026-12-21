import * as THREE from "three";
import { RING_R } from "./layout";
import type { StackRuntime } from "./runtime";
import type { StackWorld } from "./world";

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Places the HTML overlay (layer labels, tool buttons) over the scene once
 * per frame: project the 3D point, write `transform` and `opacity` straight
 * to the element. No React render, and a write only when a value actually
 * moved, so a resting scene costs almost no style work.
 */
export class OverlayWriter {
  private toolCache = new WeakMap<
    HTMLElement,
    {
      x: number;
      y: number;
      o: number;
      hidden: boolean;
      lit: boolean;
      /** Label width, measured once (only to decide which side it fits). */
      w: number;
      left: boolean;
    }
  >();
  private layerCache = new WeakMap<
    HTMLElement,
    { y: number; o: number; active: boolean }
  >();
  private readonly v = new THREE.Vector3();

  write(
    rt: StackRuntime,
    world: StackWorld,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    isRtl: boolean,
    compact: boolean,
  ) {
    const layout = rt.layout;
    const v = this.v;
    const spotOn = rt.spot.size > 0;
    const selected = rt.selectedId;
    const active = document.activeElement;
    const focalPx = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const camPos = camera.position;
    const screen = rt.screen;
    const activeLayer =
      active instanceof HTMLElement && active.dataset.layer
        ? Number(active.dataset.layer)
        : -1;

    // ── Tools ──────────────────────────────────────────────────────────
    for (let i = 0; i < layout.nodes.length; i++) {
      const node = layout.nodes[i];
      v.set(
        world.nodePos[i * 3],
        world.nodePos[i * 3 + 1],
        world.nodePos[i * 3 + 2],
      );
      const depth = v.distanceTo(camPos);
      v.project(camera);
      const x = (v.x + 1) * 0.5 * width;
      const y = (1 - v.y) * 0.5 * height;

      const k = Math.min(1, Math.max(0, world.nodeK[i]));
      const act = world.nodeAct[i];
      const glow = world.nodeGlow[i];
      const front = world.nodeFront[i];

      if (i * 3 + 2 < screen.length) {
        screen[i * 3] = x;
        screen[i * 3 + 1] = y;
        screen[i * 3 + 2] =
          k > 0.6 && Math.max(act, glow) >= 0.45 && v.z < 1 ? 1 : 0;
      }

      const el = rt.toolEls.get(node.id);
      if (!el) continue;

      let o = k * Math.min(1, (act * 0.85 + glow) * (0.35 + 0.65 * front));
      // On a phone the rings crowd: only the active layer (and lit tools) keep labels.
      if (compact) o *= Math.max(smooth(0.55, 0.95, act), glow);
      if (spotOn) o *= 0.35 + 0.65 * glow;
      if (rt.highContrast) o = Math.max(o, k * 0.6);
      if (node.id === selected || el === active) o = Math.max(o, k > 0 ? 1 : 0);
      if (v.z > 1) o = 0;

      // Sit just outside the dot's rim, whatever its size on screen.
      const rimPx =
        (node.size * 0.3125 * k * (1 + 0.35 * glow) * focalPx) /
        Math.max(depth, 0.1);
      const off = rimPx + 6;

      let c = this.toolCache.get(el);
      if (!c) {
        c = {
          x: Number.NaN,
          y: Number.NaN,
          o: -1,
          hidden: false,
          lit: false,
          w: el.offsetWidth,
          left: isRtl,
        };
        this.toolCache.set(el, c);
      }
      // The label sits on the inline-end side of its dot (left in RTL), and
      // flips to the other side when it would run off the stage.
      const left = isRtl ? x - off - c.w >= 6 : x + off + c.w > width - 6;
      const lx = left ? x - off : x + off;
      // (Written as !(<=) so the NaN of a fresh cache entry counts as moved.)
      if (
        left !== c.left ||
        !(Math.abs(c.x - lx) <= 0.05 && Math.abs(c.y - y) <= 0.05)
      ) {
        c.x = lx;
        c.y = y;
        c.left = left;
        el.style.transform = left
          ? `translate3d(${lx.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-100%, -50%)`
          : `translate3d(${lx.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateY(-50%)`;
      }
      if (Math.abs(c.o - o) > 0.004) {
        c.o = o;
        el.style.opacity = o.toFixed(3);
      }
      const hidden = o < 0.12;
      if (hidden !== c.hidden) {
        c.hidden = hidden;
        if (hidden) el.dataset.faint = "";
        else delete el.dataset.faint;
      }
      const lit = glow > 0.5;
      if (lit !== c.lit) {
        c.lit = lit;
        if (lit) el.dataset.lit = "";
        else delete el.dataset.lit;
      }
    }

    // ── Layer labels ───────────────────────────────────────────────────
    // Each tracks its ring's edge on the label's side of the stage.
    const cl = Math.hypot(camPos.x, camPos.z) || 1;
    const cx = camPos.x / cl;
    const cz = camPos.z / cl;
    const side = isRtl ? -1 : 1;
    const captionOn = !!rt.getUi().captionId;
    for (let i = 0; i < layout.layerCount; i++) {
      const el = rt.layerEls[i];
      if (!el) continue;
      const k = world.layerK[i] ?? 0;
      const act = world.layerAct[i] ?? 0;
      const r = RING_R * (0.4 + 0.6 * k);
      v.set(-cz * r * side, world.layerYNow[i] ?? 0, cx * r * side).project(
        camera,
      );
      const y = (1 - v.y) * 0.5 * height;
      // On a phone every layer is in frame at once: only the active one speaks up.
      let o = compact ? k * (0.14 + 0.86 * act * act) : k * (0.3 + 0.7 * act);
      if (rt.highContrast) o = Math.max(o, k * 0.75);
      // Step aside for the caption, which shares the start edge.
      const band = rt.captionBand;
      if (
        captionOn &&
        band.bottom > band.top &&
        y > band.top - 16 &&
        y < band.bottom + 16
      )
        o *= 0.12;
      if (activeLayer === i) o = Math.max(o, k);

      let c = this.layerCache.get(el);
      if (!c) {
        c = { y: Number.NaN, o: -1, active: false };
        this.layerCache.set(el, c);
      }
      if (!(Math.abs(c.y - y) <= 0.05)) {
        c.y = y;
        // The dot (first line) sits on the ring's edge; the meta hangs below.
        el.style.transform = `translate3d(0, ${(y - 6).toFixed(1)}px, 0)`;
      }
      if (Math.abs(c.o - o) > 0.004) {
        c.o = o;
        el.style.opacity = o.toFixed(3);
      }
      const isActive = act > 0.9;
      if (isActive !== c.active) {
        c.active = isActive;
        if (isActive) el.dataset.active = "";
        else delete el.dataset.active;
      }
    }
  }

  /** Forget cached values and widths (direction, layout or fonts changed). */
  reset() {
    this.toolCache = new WeakMap();
    this.layerCache = new WeakMap();
  }
}
