import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, cancelFrame, frame, motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";
import { getLenis } from "../../hooks/useSmoothScroll";
import { EASE_OUT, REVEAL_SPRING } from "../../motion/tokens";
import SkillIcon from "./SkillIcon";
import type { StackLayer, StackModel, StackTool } from "./stack/model";
import "./stack-index.css";

/**
 * The stack as a type specimen: the rendering used when there is no WebGL or
 * the visitor prefers reduced motion. Same model as the 3D scene, so every
 * count and project list matches it.
 *
 * One row per layer. Each tool is set at a size that follows how many shipped
 * projects use it (sqrt, so a tool in ten projects reads bigger than one in
 * two without drowning the rest). Hovering, focusing or tapping a tool steps
 * everything else back and opens a panel under its row with the projects it
 * shipped in; hovering one of those projects lights the tools it was built
 * with across every layer, which is the "thread" of the 3D scene in type.
 */

/** Tools are keyed by name, not id: ids swap from "static-N" to database ids
 *  when the live skill list arrives, and a remount would drop keyboard focus. */
const keyOf = (tool: StackTool) => tool.name.trim().toLowerCase();

/** Size weight before any project has loaded: every tool at one even size. */
const NEUTRAL_WEIGHT = 0.3;
/** Dwell before a hovered tool takes over, so sweeping across doesn't flicker. */
const HOVER_INTENT_MS = 90;
/** Grace before the panel closes once the pointer leaves the index. */
const LEAVE_CLOSE_MS = 220;
const ARABIC = /[\u0600-\u06FF]/;

type Active = { key: string; row: number; pinned: boolean };

function scrollByInstant(dy: number) {
  const lenis = getLenis();
  if (lenis) lenis.scrollTo(window.scrollY + dy, { immediate: true, force: true });
  else window.scrollTo({ top: window.scrollY + dy, behavior: "instant" });
}

/**
 * Keep `el` where it is on screen while a panel above it collapses. Without
 * this, moving from one row to a lower one pulls the target up from under the
 * pointer (or finger) by the height of the closing panel. Runs after motion's
 * render step each frame so the correction lands in the same paint.
 */
function holdInPlace(el: HTMLElement, ms = 520): () => void {
  const target = el.getBoundingClientRect().top;
  const end = performance.now() + ms;
  let done = false;
  const stop = () => {
    done = true;
    cancelFrame(tick);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchmove", stop);
  };
  const tick = () => {
    if (done) return;
    if (!el.isConnected || performance.now() > end) return stop();
    const dy = el.getBoundingClientRect().top - target;
    if (Math.abs(dy) >= 0.5) scrollByInstant(dy);
    frame.postRender(tick);
  };
  // The visitor's own scroll wins.
  window.addEventListener("wheel", stop, { passive: true });
  window.addEventListener("touchmove", stop, { passive: true });
  frame.postRender(tick);
  return stop;
}

export default function StackIndex({ model }: { model: StackModel }) {
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();
  const uid = useId();

  // Until projects load every tool has 0 uses. Rather than flash the whole
  // stack at "tried" size and then jump, hold every tool at one neutral size
  // with no counts, then fade the weighted set in once the numbers exist.
  const weighted = model.layers.some((l) => l.uses > 0);
  const [startedNeutral] = useState(!weighted);

  const [active, setActive] = useState<Active | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  // One tab stop per layer (roving tabindex): Tab goes from a tool straight to
  // the projects it opened, then on to the next layer; arrows move along a layer.
  const [rowStops, setRowStops] = useState<Record<number, string>>({});

  const rootRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const activeRef = useRef(active);
  activeRef.current = active;
  const intent = useRef<{ key: string; timer: number } | null>(null);
  const leaveTimer = useRef(0);
  const lastScroll = useRef(0);
  const lastMove = useRef({ x: 0, y: 0, t: 0 });
  const dismissed = useRef<string | null>(null);
  const suppressFocusOpen = useRef(false);
  const stopHold = useRef<(() => void) | null>(null);

  const byKey = useMemo(() => {
    const m = new Map<string, StackTool>();
    for (const layer of model.layers) for (const tool of layer.tools) m.set(keyOf(tool), tool);
    return m;
  }, [model]);

  // The active tool can vanish if the skill list is edited underneath us.
  const activeTool = active ? byKey.get(active.key) ?? null : null;

  const litKeys = useMemo(() => {
    const s = new Set<string>();
    if (!thread) return s;
    for (const [key, tool] of byKey) if (tool.projects.some((p) => p.id === thread)) s.add(key);
    return s;
  }, [thread, byKey]);

  const clearIntent = () => {
    if (intent.current) window.clearTimeout(intent.current.timer);
    intent.current = null;
  };

  const close = useCallback(() => {
    clearIntent();
    setActive(null);
    setThread(null);
  }, []);

  const activate = useCallback((tool: StackTool, pinned: boolean) => {
    clearIntent();
    window.clearTimeout(leaveTimer.current);
    const prev = activeRef.current;
    const key = keyOf(tool);
    const el = buttons.current.get(key);
    // A panel above is about to close: keep the new target under the pointer.
    if (prev && prev.row < tool.layer && el) {
      stopHold.current?.();
      stopHold.current = holdInPlace(el);
    }
    dismissed.current = null;
    setThread(null);
    setActive({ key, row: tool.layer, pinned });
  }, []);

  // Pointer hover only counts when the mouse really moved: scrolling the page
  // under a resting cursor must not open panels.
  useEffect(() => {
    const onScroll = () => (lastScroll.current = performance.now());
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes from anywhere; a tap or click outside closes a pinned panel.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const cur = activeRef.current;
      if (!cur) return;
      const btn = buttons.current.get(cur.key);
      const root = rootRef.current;
      if (btn && root && root.contains(document.activeElement) && document.activeElement !== btn) {
        suppressFocusOpen.current = true;
        btn.focus();
      }
      dismissed.current = cur.key;
      close();
    };
    const onDown = (e: PointerEvent) => {
      if (!activeRef.current?.pinned) return;
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [active, close]);

  useEffect(
    () => () => {
      clearIntent();
      window.clearTimeout(leaveTimer.current);
      stopHold.current?.();
    },
    [],
  );

  const onToolPointerMove = (tool: StackTool, e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (performance.now() - lastScroll.current < 150) return;
    const key = keyOf(tool);
    const cur = activeRef.current;
    if (cur?.pinned || dismissed.current === key) return;
    if (cur?.key === key) return clearIntent();
    // Hover intent: the dwell restarts while the pointer is still travelling,
    // so sweeping down across a line of tools towards the open panel doesn't
    // hand the panel to every tool on the way.
    const now = performance.now();
    const last = lastMove.current;
    lastMove.current = { x: e.clientX, y: e.clientY, t: now };
    const speed = Math.hypot(e.clientX - last.x, e.clientY - last.y) / Math.max(now - last.t, 1);
    if (intent.current?.key === key && speed < 0.3) return;
    clearIntent();
    intent.current = { key, timer: window.setTimeout(() => activate(tool, false), HOVER_INTENT_MS) };
  };

  const onToolPointerLeave = (tool: StackTool) => {
    const key = keyOf(tool);
    if (intent.current?.key === key) clearIntent();
    if (dismissed.current === key) dismissed.current = null;
  };

  const onToolFocus = (tool: StackTool, e: React.FocusEvent<HTMLButtonElement>) => {
    const key = keyOf(tool);
    setRowStops((s) => (s[tool.layer] === key ? s : { ...s, [tool.layer]: key }));
    if (suppressFocusOpen.current) {
      suppressFocusOpen.current = false;
      return;
    }
    // Keyboard focus opens; the focus a mouse click gives a button does not
    // (the click itself decides).
    if (!e.currentTarget.matches(":focus-visible")) return;
    if (activeRef.current?.key === key) return;
    activate(tool, false);
  };

  const onToolKeyDown = (tool: StackTool, e: React.KeyboardEvent) => {
    const layer = model.layers[tool.layer];
    if (!layer) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      ArrowDown: 1,
      ArrowUp: -1,
    };
    const n = layer.tools.length;
    let next: number;
    if (e.key in step) next = (tool.order + step[e.key] + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else return;
    e.preventDefault();
    buttons.current.get(keyOf(layer.tools[next]))?.focus();
  };

  const onToolClick = (tool: StackTool, e: React.MouseEvent) => {
    const key = keyOf(tool);
    const cur = activeRef.current;
    const fromKeyboard = e.detail === 0;
    if (cur?.key === key) {
      if (fromKeyboard || cur.pinned) {
        dismissed.current = key;
        close();
      } else {
        // Hover opened it; a click keeps it open while the pointer travels.
        setActive({ ...cur, pinned: true });
      }
      return;
    }
    activate(tool, !fromKeyboard);
  };

  const onRootPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") window.clearTimeout(leaveTimer.current);
  };
  const onRootPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearIntent();
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      if (!activeRef.current?.pinned) close();
    }, LEAVE_CLOSE_MS);
  };
  const onRootBlur = (e: React.FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && rootRef.current?.contains(next)) return;
    if (!activeRef.current?.pinned) close();
    else setThread(null);
  };

  const focusing = active !== null || thread !== null;
  const panelTransition = reduce
    ? { duration: 0 }
    : { height: { duration: 0.42, ease: EASE_OUT }, opacity: { duration: 0.26, delay: 0.06 } };
  const panelExit = reduce
    ? { duration: 0 }
    : { height: { duration: 0.32, ease: EASE_OUT }, opacity: { duration: 0.14 } };

  return (
    <div
      ref={rootRef}
      className="si"
      data-focus={focusing || undefined}
      data-weighted={weighted || undefined}
      onPointerEnter={onRootPointerEnter}
      onPointerLeave={onRootPointerLeave}
      onBlur={onRootBlur}
    >
      <motion.div
        className="si-key"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, margin: "0px 0px -10% 0px" }}
        transition={{ duration: 0.6, ease: EASE_OUT }}
      >
        <p className="si-legend">
          <span className="si-legend-item">
            <span className="si-legend-glyph is-large" aria-hidden>
              Aa{weighted && <sup>{model.maxUses}</sup>}
            </span>
            {t("skills.legendShipped")}
          </span>
          <span className="si-legend-item">
            <span className="si-legend-glyph is-small" aria-hidden>
              Aa
            </span>
            {t("skills.legendTried")}
          </span>
        </p>
        <p className="si-hint">
          <span className="si-hint-hover">{t("skills.hintHover")}</span>
          <span className="si-hint-tap">{t("skills.hintTap")}</span>
          <span className="si-hint-keys">
            {t("skills.hintKeys")}
          </span>
        </p>
      </motion.div>

      <ol className="si-layers" aria-label={t("skills.listLabel")}>
        {model.layers.map((layer) => (
          <Row
            key={layer.slug}
            uid={uid}
            layer={layer}
            maxUses={model.maxUses}
            weighted={weighted}
            fadeWeights={startedNeutral}
            activeKey={active?.key ?? null}
            stopKey={active?.row === layer.index ? active.key : rowStops[layer.index]}
            activeTool={activeTool && activeTool.layer === layer.index ? activeTool : null}
            litKeys={litKeys}
            panelTransition={panelTransition}
            panelExit={panelExit}
            registerButton={(key, el) => {
              if (el) buttons.current.set(key, el);
              else buttons.current.delete(key);
            }}
            onToolPointerMove={onToolPointerMove}
            onToolPointerLeave={onToolPointerLeave}
            onToolFocus={onToolFocus}
            onToolKeyDown={onToolKeyDown}
            onToolClick={onToolClick}
            onThread={setThread}
          />
        ))}
      </ol>
      <div className="si-end" aria-hidden>
        <span className="si-dot is-open" />
      </div>
    </div>
  );
}

type RowProps = {
  uid: string;
  layer: StackLayer;
  maxUses: number;
  weighted: boolean;
  fadeWeights: boolean;
  activeKey: string | null;
  /** The tool that takes Tab in this layer; the first one when unset. */
  stopKey: string | undefined;
  /** The active tool, when it belongs to this row. */
  activeTool: StackTool | null;
  litKeys: Set<string>;
  panelTransition: object;
  panelExit: object;
  registerButton: (key: string, el: HTMLButtonElement | null) => void;
  onToolPointerMove: (tool: StackTool, e: React.PointerEvent) => void;
  onToolPointerLeave: (tool: StackTool) => void;
  onToolFocus: (tool: StackTool, e: React.FocusEvent<HTMLButtonElement>) => void;
  onToolKeyDown: (tool: StackTool, e: React.KeyboardEvent) => void;
  onToolClick: (tool: StackTool, e: React.MouseEvent) => void;
  onThread: (projectId: string | null) => void;
};

function Row({
  uid,
  layer,
  maxUses,
  weighted,
  fadeWeights,
  activeKey,
  stopKey,
  activeTool,
  litKeys,
  panelTransition,
  panelExit,
  registerButton,
  onToolPointerMove,
  onToolPointerLeave,
  onToolFocus,
  onToolKeyDown,
  onToolClick,
  onThread,
}: RowProps) {
  const { t } = useTranslation();
  const labelId = `${uid}-layer-${layer.index}`;
  const metaId = `${uid}-meta-${layer.index}`;
  const panelId = `${uid}-panel-${layer.index}`;
  const headingId = `${uid}-panel-title-${layer.index}`;
  const stop = stopKey && layer.tools.some((tool) => keyOf(tool) === stopKey) ? stopKey : layer.tools[0] && keyOf(layer.tools[0]);
  const lit = activeTool !== null || layer.tools.some((tool) => litKeys.has(keyOf(tool)));

  return (
    <motion.li
      className="si-row"
      data-lit={lit || undefined}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
    >
      <motion.span
        aria-hidden
        className="si-rule"
        variants={{
          hidden: { scaleX: 0 },
          visible: { scaleX: 1, transition: { duration: 1.1, ease: EASE_OUT } },
        }}
      />
      <motion.span
        aria-hidden
        className="si-dot"
        variants={{
          hidden: { opacity: 0, scale: 0.4 },
          visible: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: EASE_OUT, delay: 0.1 } },
        }}
      />

      <motion.div
        className="si-label"
        variants={{
          hidden: { opacity: 0, y: 18 },
          visible: { opacity: 1, y: 0, transition: { ...REVEAL_SPRING, delay: 0.08 } },
        }}
      >
        <span className="si-label-name">
          <span className="si-label-index" aria-hidden>
            {String(layer.index + 1).padStart(2, "0")}
          </span>
          <span id={labelId}>{layer.label}</span>
        </span>
        <span id={metaId} className="si-label-meta">
          {t("skills.layerMeta", { tools: layer.tools.length, uses: weighted ? layer.uses : "–" })}
        </span>
      </motion.div>

      <motion.ul
        className="si-tools"
        aria-labelledby={labelId}
        aria-describedby={metaId}
        variants={{
          hidden: { opacity: 0, y: 26 },
          visible: { opacity: 1, y: 0, transition: { ...REVEAL_SPRING, delay: 0.14 } },
        }}
      >
        {layer.tools.map((tool) => {
          const key = keyOf(tool);
          const uses = tool.projects.length;
          const tried = weighted && uses === 0;
          const w = weighted ? Math.sqrt(uses / maxUses) : NEUTRAL_WEIGHT;
          const on = key === activeKey;
          return (
            <li
              key={key}
              className="si-tool"
              data-on={on || undefined}
              data-lit={litKeys.has(key) || undefined}
              data-tried={tried || undefined}
              data-arabic={ARABIC.test(tool.name) || undefined}
              style={{ ["--w" as string]: w.toFixed(3) }}
            >
              <button
                ref={(el) => registerButton(key, el)}
                type="button"
                className="si-tool-btn"
                aria-label={weighted ? `${tool.name}, ${t("skills.shippedIn", { count: uses })}` : tool.name}
                aria-expanded={on}
                aria-controls={panelId}
                tabIndex={key === stop ? 0 : -1}
                onPointerMove={(e) => onToolPointerMove(tool, e)}
                onPointerLeave={() => onToolPointerLeave(tool)}
                onFocus={(e) => onToolFocus(tool, e)}
                onKeyDown={(e) => onToolKeyDown(tool, e)}
                onClick={(e) => onToolClick(tool, e)}
              >
                <motion.span
                  // Remounts once when the weights arrive, so the size change
                  // reads as a fade rather than a jump.
                  key={weighted ? "w" : "n"}
                  className="si-tool-face"
                  dir="auto"
                  initial={fadeWeights && weighted ? { opacity: 0, y: 10 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EASE_OUT, delay: Math.min(tool.order, 8) * 0.03 }}
                >
                  <span className="si-tool-name">{tool.name}</span>
                  {weighted && uses > 0 && (
                    <sup className="si-tool-count" aria-hidden>
                      {uses}
                    </sup>
                  )}
                </motion.span>
              </button>
            </li>
          );
        })}
      </motion.ul>

      <div id={panelId} className="si-panel-slot">
        <AnimatePresence initial={false}>
          {activeTool && (
            <motion.div
              key="panel"
              className="si-panel-clip"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1, transition: panelTransition }}
              exit={{ height: 0, opacity: 0, transition: panelExit }}
            >
              <motion.section
                key={keyOf(activeTool)}
                className="si-panel"
                aria-labelledby={headingId}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2 }}
              >
                <div className="si-panel-head">
                  <h3 id={headingId} className="si-panel-title">
                    <span className="si-panel-icon">
                      <SkillIcon skill={{ ...activeTool.skill, color: "currentColor" }} size={20} />
                    </span>
                    <span dir="auto">{activeTool.name}</span>
                  </h3>
                  {weighted && (
                    <p className="si-panel-count">
                      {t("skills.shippedIn", { count: activeTool.projects.length })}
                    </p>
                  )}
                </div>
                {activeTool.projects.length > 0 && (
                  <ul className="si-chips" aria-labelledby={headingId}>
                    {activeTool.projects.map((p) => (
                      <li key={p.id}>
                        <Link
                          to={`/projects/${p.slug}`}
                          className="si-chip"
                          data-featured={p.featured || undefined}
                          aria-label={t("skills.openProject", { name: p.title })}
                          onPointerEnter={(e) => e.pointerType === "mouse" && onThread(p.id)}
                          onPointerLeave={(e) => e.pointerType === "mouse" && onThread(null)}
                          onFocus={() => onThread(p.id)}
                          onBlur={() => onThread(null)}
                        >
                          <span dir="auto">{p.title}</span>
                          <FiArrowUpRight className="si-chip-arrow" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}
