import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { FaArrowRight, FaExternalLinkAlt, FaGithub } from "react-icons/fa";
import type { Project } from "../../lib/supabase";
import FeaturedProjectStack, { SHOWCASE_PRESET_COLORS } from "../projects/FeaturedProjectStack";
import SkillChips from "../projects/SkillChips";
import { EASE_OUT } from "../../motion/tokens";
import { useNightStage } from "../../motion/useNightStage";
import { getLenis } from "../../hooks/useSmoothScroll";
import {
  buildKeyframes,
  progressForStation,
  sectionHeightVh,
  stationAt,
  type StationState,
} from "./timeline";
import type { ViewportRect, WalkStation } from "./types";

// three.js and the scene ship in their own chunk, fetched only when the
// section gets close. Visitors who never scroll this far never pay for it.
const WalkCanvas = lazy(() => import("./WalkCanvas"));

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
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
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
  return near;
}

const pad = (n: number) => String(n).padStart(2, "0");

type Props = { projects: Project[] };

/**
 * Featured projects as a scroll-driven walk: a tall section with a pinned
 * WebGL stage. Scrolling moves a camera along a glowing commit line past one
 * floating screen per project, and the project's copy swaps in over the
 * canvas while the camera is parked at it.
 *
 * Falls back to the stacked-card showcase for reduced motion or no WebGL.
 */
export default function ProjectWalk({ projects }: Props) {
  const reduce = useReducedMotion();
  const [webgl] = useState(hasWebGL);
  if (reduce || !webgl) return <FeaturedProjectStack projects={projects} />;
  return <Walk projects={projects} />;
}

function Walk({ projects }: Props) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";
  const sectionRef = useRef<HTMLElement>(null);
  const compact = useMedia("(max-width: 767px)");
  const lowPower = useMedia("(pointer: coarse)") || compact;

  const n = projects.length;
  const frames = useMemo(() => buildKeyframes(n), [n]);
  const stations = useMemo<WalkStation[]>(
    () =>
      projects.map((p, i) => ({
        id: p.id,
        title: p.title,
        imageUrl: p.showcase_image_url || p.image_url,
        color: p.showcase_color || SHOWCASE_PRESET_COLORS[i % SHOWCASE_PRESET_COLORS.length],
      })),
    [projects],
  );

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });

  const clipPath = useNightStage(sectionRef, { pinned: true });

  // Mount the canvas a screen early so it is warm on arrival; render frames
  // only while the stage is actually on screen.
  const near = useNear(sectionRef, "120% 0px 120% 0px");
  const onScreen = useNear(sectionRef, "0px");
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (near) setMounted(true);
  }, [near]);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  // Overlay state changes only when the station or its visibility flips, so
  // React re-renders a handful of times per walk, not on every scroll frame.
  const [station, setStation] = useState<StationState>({ index: -1, focus: 0 });
  const [showCopy, setShowCopy] = useState(false);
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    const next = stationAt(frames, n, p);
    setStation((prev) => (prev.index === next.index ? prev : next));
    setShowCopy(next.index >= 0 && next.focus > 0.45);
  });

  const introOpacity = useTransform(scrollYProgress, [0, 0.06], [1, 0]);
  const railScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  const jumpTo = (i: number) => {
    const el = sectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const y = top + progressForStation(frames, i) * (el.offsetHeight - window.innerHeight);
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: "smooth" });
  };

  const active = station.index >= 0 ? projects[station.index] : null;

  // Every station's copy is also rendered once, invisibly, in the exact spot
  // the real copy will occupy. Measuring those ghosts gives the scene each
  // station's text box before it animates in, so the camera can frame the
  // screen above it (and fade the line behind it) without shifting later.
  const stageRef = useRef<HTMLDivElement>(null);
  const ghostRefs = useRef<(HTMLElement | null)[]>([]);
  const copyRects = useMotionValue<(ViewportRect | null)[]>([]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const s = stage.getBoundingClientRect();
      if (!s.width || !s.height) return;
      copyRects.set(
        projects.map((_, i) => {
          const el = ghostRefs.current[i];
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            left: (r.left - s.left) / s.width,
            right: (r.right - s.left) / s.width,
            top: (r.top - s.top) / s.height,
            bottom: (r.bottom - s.top) / s.height,
          };
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    for (const el of ghostRefs.current) if (el) ro.observe(el);
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [projects, copyRects, isRtl]);

  return (
    <section
      ref={sectionRef}
      className="full-bleed relative"
      style={{ height: `${sectionHeightVh(n, compact)}vh` }}
      aria-label={t("projects.featuredLabel")}
    >
      {/* The stage is as tall as the screen gets (lvh), so no strip of light
          page shows under it when a phone's toolbar slides away; the copy keeps
          to the height that is always visible (svh). */}
      <motion.div
        ref={stageRef}
        className="walk-stage sticky top-0 h-[100lvh] w-full overflow-hidden"
        style={{ clipPath }}
      >
        {/* Poster: what you see until the first frame lands. */}
        <div className="absolute inset-0 walk-poster" />

        {mounted && (
          <motion.div
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 1 : 0 }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
            aria-hidden
          >
            <Suspense fallback={null}>
              <WalkCanvas
                stations={stations}
                progress={scrollYProgress}
                active={onScreen}
                isRtl={isRtl}
                lowPower={lowPower}
                onReady={handleReady}
                copyRects={copyRects}
              />
            </Suspense>
          </motion.div>
        )}

        {/* Legibility: darken the edges the copy sits on. */}
        <div className="absolute inset-0 walk-shade pointer-events-none" />

        <div className="relative z-10 h-[100svh] w-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-16 flex flex-col justify-between pt-28 pb-10 sm:pb-12 pointer-events-none">
          <motion.div style={{ opacity: introOpacity }} className="flex flex-col gap-3 max-w-md">
            <span className="section-label">{t("projects.featuredLabel")}</span>
            <p className="text-sm" style={{ color: "var(--color-muted)" }}>
              {t("projects.featuredHint")}
            </p>
          </motion.div>

          <div className="flex flex-col gap-8">
            <div className="relative min-h-[15rem] sm:min-h-[17rem] flex items-end">
              {/* Measuring ghosts: invisible (not focusable, not announced). */}
              <div className="absolute inset-0 invisible pointer-events-none" aria-hidden>
                {projects.map((p, i) => (
                  <article
                    key={p.id}
                    ref={(el) => {
                      ghostRefs.current[i] = el;
                    }}
                    className="absolute bottom-0 start-0 flex flex-col gap-4 max-w-xl"
                  >
                    <CopyBlock project={p} index={i} n={n} Line={PlainLine} />
                  </article>
                ))}
              </div>
              <AnimatePresence mode="wait">
                {active && showCopy && (
                  <motion.article
                    key={active.id}
                    className="flex flex-col gap-4 max-w-xl pointer-events-auto"
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    variants={{
                      hidden: {},
                      visible: { transition: { staggerChildren: 0.06 } },
                      exit: { opacity: 0, y: -12, transition: { duration: 0.25, ease: EASE_OUT } },
                    }}
                  >
                    <CopyBlock project={active} index={station.index} n={n} Line={CopyLine} />
                  </motion.article>
                )}
              </AnimatePresence>
            </div>

            {/* Progress rail: the commit line in miniature. Each dot jumps. */}
            <div className="relative h-6 pointer-events-auto">
              <div className="absolute inset-x-0 top-1/2 h-px" style={{ background: "var(--color-border)" }} />
              <motion.div
                className="absolute inset-x-0 top-1/2 h-px origin-left rtl:origin-right"
                style={{ background: "var(--color-signal)", scaleX: railScale }}
              />
              {projects.map((p, i) => {
                const at = progressForStation(frames, i) * 100;
                const isActive = station.index === i;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => jumpTo(i)}
                    className="walk-dot absolute top-1/2 -translate-y-1/2 rtl:translate-x-1/2 ltr:-translate-x-1/2"
                    style={{ insetInlineStart: `${at}%` }}
                    data-active={isActive || undefined}
                    aria-label={`${pad(i + 1)} · ${p.title}`}
                    aria-current={isActive ? "step" : undefined}
                  >
                    <span />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

function CopyLine({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 18 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } },
      }}
    >
      {children}
    </motion.div>
  );
}

function PlainLine({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>;
}

type CopyBlockProps = {
  project: Project;
  index: number;
  n: number;
  /** Wraps each line: animated for the real copy, plain for the ghosts. */
  Line: (props: { children: React.ReactNode }) => React.ReactElement;
};

/** A station's copy: label, title, description, skills and links. */
function CopyBlock({ project, index, n, Line }: CopyBlockProps) {
  const { t } = useTranslation();
  return (
    <>
      <Line>
        <span className="section-label" style={{ color: "var(--color-signal)" }}>
          {pad(index + 1)} / {pad(n)}
          {project.associated_work && (
            <span style={{ color: "var(--color-muted)" }}>
              {"  ·  "}
              {project.associated_work.company_name}
            </span>
          )}
        </span>
      </Line>
      <Line>
        <h3 className="walk-title">{project.title}</h3>
      </Line>
      {project.description && (
        <Line>
          <p className="text-sm sm:text-base leading-relaxed line-clamp-2" style={{ color: "var(--color-muted)" }}>
            {project.description}
          </p>
        </Line>
      )}
      {project.skills.length > 0 && (
        <Line>
          {/* Icons alone on a phone, where a line of names wouldn't fit. */}
          <div className="sm:hidden">
            <SkillChips skills={project.skills} max={7} size={30} />
          </div>
          <div className="hidden sm:block">
            <SkillChips skills={project.skills} variant="line" max={5} />
          </div>
        </Line>
      )}
      <Line>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link
            to={`/projects/${project.slug}`}
            className="btn-signal group inline-flex items-center gap-2 h-11 ps-5 pe-4 rounded-full text-sm font-semibold"
          >
            {t("projects.viewDetails")}
            <span className="flex rtl:-scale-x-100">
              <FaArrowRight size={11} className="transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </Link>
          {project.live_url && (
            <a
              href={project.live_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("projects.openLive", { title: project.title })}
              className="walk-icon-btn w-11 h-11 rounded-full flex items-center justify-center"
            >
              <FaExternalLinkAlt size={13} />
            </a>
          )}
          {project.github_url && (
            <a
              href={project.github_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("projects.openRepo", { title: project.title })}
              className="walk-icon-btn w-11 h-11 rounded-full flex items-center justify-center"
            >
              <FaGithub size={15} />
            </a>
          )}
        </div>
      </Line>
    </>
  );
}
