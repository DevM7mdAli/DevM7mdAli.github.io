import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useScroll } from "motion/react";
import { EASE_OUT } from "../../../motion/tokens";
import { useNightStage } from "../../../motion/useNightStage";
import type { StackModel, StackTool } from "./model";
import { StackRuntime } from "./scene/runtime";
import "./stack.css";

// three.js and the scene ship in their own chunk, fetched only when the
// stage gets close. Shared with the project walk.
const StackCanvas = lazy(() => import("./scene/StackCanvas"));

export type StackSceneProps = {
  model: StackModel;
};

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** Tracks whether an element is within `margin` of the viewport. */
function useNear(ref: React.RefObject<HTMLElement | null>, margin: string) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), {
      rootMargin: margin,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
  return near;
}

const pad = (n: number) => String(n).padStart(2, "0");
const CARD_ID = "stack-card";
/** Tools named in the tour caption; the thread itself shows them all. */
const CAPTION_TOOLS = 5;
/** Pick radius around a node, in CSS px. Fingers get more room. */
const PICK_MOUSE = 28;
const PICK_TOUCH = 36;

/**
 * The Skills stack in 3D: layers of tools stacked down a commit spine, every
 * shipped project a thread of light through the tools it was built with.
 *
 * The HTML overlay is the accessible structure: per layer a labelled list of
 * real buttons, positioned every frame by the scene (no React render per
 * frame), and a polite live region for the selected tool's card. The canvas
 * itself is decorative and hidden from assistive tech.
 */
export default function StackScene({ model }: StackSceneProps) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir(i18n.language) === "rtl";
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);

  const [rt] = useState(() => new StackRuntime(model));
  useLayoutEffect(() => {
    rt.setModel(model);
  }, [rt, model]);
  useEffect(() => () => rt.dispose(), [rt]);
  const ui = useSyncExternalStore(rt.subscribe, rt.getUi, rt.getUi);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start end", "end start"],
  });
  useEffect(() => {
    rt.progress = () => scrollYProgress.get();
  }, [rt, scrollYProgress]);

  const clipPath = useNightStage(stageRef, { pinned: false });

  const compact = useMedia("(max-width: 767px)");
  const coarse = useMedia("(pointer: coarse)");
  const lowPower = coarse || compact;
  const highContrast = useMedia("(prefers-contrast: more)");
  useEffect(() => {
    rt.highContrast = highContrast;
  }, [rt, highContrast]);

  // Mount the canvas a screen early so it's warm on arrival; render only
  // while on screen; start the intro once the stage is well into view.
  const near = useNear(stageRef, "120% 0px 120% 0px");
  const onScreen = useNear(stageRef, "0px");
  const inView = useNear(stageRef, "0px 0px -35% 0px");
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (near) setMounted(true);
  }, [near]);
  useEffect(() => {
    if (inView) rt.armed = true;
  }, [rt, inView]);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  // The caption's band, so layer labels on the same edge can step aside.
  useEffect(() => {
    const stage = stageRef.current;
    const cap = captionRef.current;
    if (!stage || !cap) return;
    const measure = () => {
      const s = stage.getBoundingClientRect();
      const c = cap.getBoundingClientRect();
      rt.captionBand = { top: c.top - s.top, bottom: c.bottom - s.top };
    };
    const ro = new ResizeObserver(measure);
    ro.observe(cap);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [rt]);

  // ── Pointer ──────────────────────────────────────────────────────────
  const pointerType = useRef("mouse");
  const stagePoint = (e: React.PointerEvent | React.MouseEvent) => {
    const r = stageRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const onPointerDown = (e: React.PointerEvent) => {
    pointerType.current = e.pointerType;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const target = e.target as Element;
    if (target.closest(".stack-card")) return rt.holdCard();
    const tool = target.closest<HTMLElement>("[data-tool]");
    if (tool?.dataset.tool) return rt.hover(tool.dataset.tool);
    const [x, y] = stagePoint(e);
    rt.hover(rt.pick(x, y, PICK_MOUSE));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") return;
    if ((e.target as Element).closest("button, a, .stack-card")) return;
    const [x, y] = stagePoint(e);
    const id = rt.pick(x, y, PICK_TOUCH);
    if (id) rt.togglePin(id, "tap");
    else rt.clear();
  };
  const onStageClick = (e: React.MouseEvent) => {
    if (pointerType.current === "touch") return;
    if ((e.target as Element).closest("button, a, .stack-card")) return;
    const [x, y] = stagePoint(e);
    const id = rt.pick(x, y, PICK_MOUSE);
    if (id) rt.togglePin(id, "pointer");
    else if (rt.getUi().selectedId) rt.clear();
  };

  // ── Keyboard ─────────────────────────────────────────────────────────
  const focusCardNext = useRef(false);
  const skipFocusSelect = useRef(false);
  useEffect(() => {
    if (!focusCardNext.current) return;
    focusCardNext.current = false;
    if (ui.pinned) cardRef.current?.querySelector<HTMLElement>("a")?.focus();
  }, [ui]);

  useEffect(() => {
    if (!ui.selectedId && !ui.soloId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const stage = stageRef.current;
      const inCard = !!cardRef.current?.contains(document.activeElement);
      const id = rt.getUi().selectedId;
      rt.clear();
      if (inCard && id) {
        // Hand focus back to the tool without re-opening its card.
        skipFocusSelect.current = true;
        rt.toolEls.get(id)?.focus({ preventScroll: true });
        skipFocusSelect.current = false;
      } else if (stage?.contains(document.activeElement))
        (document.activeElement as HTMLElement).blur?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rt, ui.selectedId, ui.soloId]);

  const onToolBlur = (e: React.FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && stageRef.current?.contains(next)) return;
    rt.blurOut();
  };

  // ── Card & caption ───────────────────────────────────────────────────
  // The card keeps its last tool while it fades out.
  const lastTool = useRef<StackTool | null>(null);
  const selectedTool = ui.selectedId
    ? (model.tools.get(ui.selectedId) ?? null)
    : null;
  if (selectedTool) lastTool.current = selectedTool;
  const cardTool =
    selectedTool ??
    (lastTool.current && model.tools.get(lastTool.current.id)) ??
    null;

  const caption = useMemo(() => {
    if (!ui.captionId) return null;
    const thread = model.threads.find((th) => th.project.id === ui.captionId);
    if (thread) {
      return {
        id: thread.project.id,
        title: thread.project.title,
        path: thread.toolIds
          .map((id) => model.tools.get(id)?.name ?? "")
          .filter(Boolean),
      };
    }
    // A single-tool project has no thread, but can still be singled out from a card.
    for (const tool of model.tools.values()) {
      const p = tool.projects.find((x) => x.id === ui.captionId);
      if (p) return { id: p.id, title: p.title, path: [tool.name] };
    }
    return null;
  }, [ui.captionId, model]);

  const maxUses = Math.max(1, model.maxUses);
  const fontPx = (uses: number) =>
    (uses > 0 ? 11 + 8 * Math.sqrt(uses / maxUses) : 10) * (compact ? 0.88 : 1);

  return (
    <motion.div
      ref={stageRef}
      className="stack-stage full-bleed"
      style={{ clipPath }}
      data-ready={ready || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => rt.leaveStage()}
      onPointerUp={onPointerUp}
      onClick={onStageClick}
    >
      <div className="stack-poster" aria-hidden />
      {mounted && (
        <div className="stack-canvas" aria-hidden>
          <Suspense fallback={null}>
            <StackCanvas
              runtime={rt}
              active={onScreen}
              lowPower={lowPower}
              isRtl={isRtl}
              compact={compact}
              onReady={handleReady}
            />
          </Suspense>
        </div>
      )}
      <div className="stack-shade" aria-hidden />

      <div
        className="stack-overlay"
        role="group"
        aria-label={t("skills.listLabel", {
          defaultValue: "Tools by stack layer",
        })}
      >
        {model.layers.map((layer) => {
          const labelId = `stack-layer-${layer.index}`;
          return (
            <div key={layer.slug} className="stack-layer">
              <h3
                id={labelId}
                className="stack-layer-label"
                ref={(el) => {
                  rt.layerEls[layer.index] = el;
                }}
              >
                <span className="stack-layer-dot" aria-hidden />
                <span className="stack-layer-text">
                  <span className="stack-layer-head">
                    <span className="stack-layer-index" aria-hidden>
                      {pad(layer.index + 1)}
                    </span>
                    <span className="stack-layer-name">{layer.label}</span>
                  </span>
                  <span className="stack-layer-meta">
                    {t("skills.layerMeta", {
                      tools: layer.tools.length,
                      uses: layer.uses,
                    })}
                  </span>
                </span>
              </h3>
              <ul className="stack-tools" aria-labelledby={labelId}>
                {layer.tools.map((tool) => {
                  const uses = tool.projects.length;
                  const selected = ui.selectedId === tool.id;
                  return (
                    <li key={tool.id}>
                      <button
                        type="button"
                        className="stack-tool"
                        // Latin name + count: keep "Name¹⁰" order in Arabic too.
                        dir="ltr"
                        data-tool={tool.id}
                        data-layer={layer.index}
                        data-zero={uses === 0 || undefined}
                        data-selected={selected || undefined}
                        aria-label={`${tool.name}, ${t("skills.shippedIn", { count: uses })}`}
                        aria-expanded={selected && ui.pinned}
                        aria-controls={CARD_ID}
                        style={{ fontSize: `${fontPx(uses).toFixed(1)}px` }}
                        ref={(el) => {
                          if (el) rt.toolEls.set(tool.id, el);
                          else if (
                            rt.toolEls.get(tool.id)?.isConnected === false
                          )
                            rt.toolEls.delete(tool.id);
                        }}
                        onFocus={(e) => {
                          if (!skipFocusSelect.current)
                            rt.focusTool(
                              tool.id,
                              e.currentTarget.matches(":focus-visible"),
                            );
                        }}
                        onBlur={onToolBlur}
                        onClick={(e) => {
                          const keyboard = e.detail === 0;
                          const source = keyboard
                            ? "keyboard"
                            : pointerType.current === "touch"
                              ? "tap"
                              : "pointer";
                          rt.togglePin(tool.id, source);
                          if (keyboard && uses > 0)
                            focusCardNext.current = true;
                        }}
                      >
                        <bdi>{tool.name}</bdi>
                        {uses > 0 && (
                          <sup className="stack-tool-count" aria-hidden>
                            {uses}
                          </sup>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      <div
        id={CARD_ID}
        ref={cardRef}
        className="stack-card"
        data-open={selectedTool ? "" : undefined}
        aria-live="polite"
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") rt.hover(null);
        }}
      >
        {cardTool && (
          <>
            <p className="stack-card-layer">
              {model.layers[cardTool.layer]?.label}
            </p>
            <p className="stack-card-title">
              <bdi>{cardTool.name}</bdi>
            </p>
            <p className="stack-card-meta">
              {t("skills.shippedIn", { count: cardTool.projects.length })}
            </p>
            {cardTool.projects.length > 0 && (
              <ul className="stack-chips">
                {cardTool.projects.map((p) => (
                  <li key={p.id}>
                    <Link
                      to={`/projects/${p.slug}`}
                      className="stack-chip"
                      data-solo={ui.soloId === p.id || undefined}
                      aria-label={t("skills.openProject", { name: p.title })}
                      tabIndex={selectedTool ? undefined : -1}
                      onPointerEnter={() => rt.setSolo(p.id)}
                      onPointerLeave={() => rt.setSolo(null)}
                      onFocus={() => rt.setSolo(p.id)}
                      onBlur={(e) => {
                        rt.setSolo(null);
                        const next = e.relatedTarget as Node | null;
                        if (!next || !stageRef.current?.contains(next))
                          rt.blurOut();
                      }}
                    >
                      <span>{p.title}</span>
                      <svg
                        aria-hidden
                        viewBox="0 0 10 10"
                        className="stack-chip-arrow"
                      >
                        <path d="M2.5 7.5 7.5 2.5M3.5 2.5h4v4" />
                      </svg>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {/* The tour's caption is a visual echo of the overlay; the buttons and
          card carry the same information for assistive tech. */}
      <div className="stack-caption" ref={captionRef} aria-hidden>
        <AnimatePresence mode="wait">
          {caption && (
            <motion.div
              key={caption.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: 0.5, ease: EASE_OUT },
              }}
              exit={{
                opacity: 0,
                y: -6,
                transition: { duration: 0.22, ease: EASE_OUT },
              }}
            >
              <p className="section-label stack-caption-eyebrow">
                {t("skills.thread")}
              </p>
              <p className="stack-caption-title">{caption.title}</p>
              <p className="stack-caption-path" dir="ltr">
                {caption.path.slice(0, CAPTION_TOOLS).join("  →  ")}
                {caption.path.length > CAPTION_TOOLS &&
                  `  +${caption.path.length - CAPTION_TOOLS}`}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <p className="section-label stack-hint">
        {coarse ? t("skills.hintTap") : t("skills.hintHover")}
      </p>
    </motion.div>
  );
}
