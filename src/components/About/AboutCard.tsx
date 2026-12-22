import { useEffect, useMemo, useRef, useState } from "react";
import { FaGithub, FaLinkedin, FaArrowRight } from "react-icons/fa";
import { MdEmail } from "react-icons/md";
import { FaSquareXTwitter } from "react-icons/fa6";
import { FiArrowUpRight } from "react-icons/fi";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useTranslation } from "react-i18next";
import { EASE_IN_OUT, EASE_OUT } from "../../motion/tokens";

type AboutCardProps = {
  about: string;
  resumeLink: string;
  linkedLink: string;
  GitHubLink: string;
  XLink: string;
  Email: string;
  customAboutEn?: string | null;
  customAboutAr?: string | null;
};

const AVATARS = ["/1.webp", "/2.webp", "/3.webp", "/4.webp", "/5.webp"];

/** When the hero choreography starts, after the nav has settled. */
const INTRO = 0.25;

// ── Commit line ──────────────────────────────────────────────────────────
// A branch line that draws itself across the hero, with commit dots that land
// as the stroke passes them. It exits the bottom edge on purpose: the 3D walk
// below picks the same line up and travels along it.
// Routed through the hero's empty space: in past the headline's right edge,
// under the avatar, and out at the bottom between the role and the CTAs.
const LINE_PATH =
  "M1500 60 C1360 120 1330 250 1200 330 C1060 416 900 400 850 480 C800 560 620 560 580 640 C540 720 650 790 650 920";
// Phones have no empty band to cross, so the line rides the side gutter and
// only turns inward below the CTAs, landing on the scroll cue.
const LINE_PATH_MOBILE = "M430 40 C392 90 381 160 381 260 L381 640 C381 760 200 770 196 900";
const COMMITS = [0.2, 0.46, 0.72];
const GLOW_LAYERS = ["hero-glow-wide", "hero-glow-mid", "hero-glow-near"];

function useIsNarrow() {
  // Any portrait screen (phones, upright tablets): the wide route would be
  // cropped to its middle by "slice" and run through the copy.
  const query = "(max-width: 639px), (max-aspect-ratio: 1/1)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

function CommitDot({ x, y, at, progress }: { x: number; y: number; at: number; progress: MotionValue<number> }) {
  const scale = useTransform(progress, [at - 0.01, at + 0.05], [0, 1]);
  const ring = useTransform(progress, [at, at + 0.12], [0.6, 2.4]);
  const ringOpacity = useTransform(progress, [at, at + 0.04, at + 0.14], [0, 0.55, 0]);
  return (
    <g transform={`translate(${x} ${y})`}>
      <motion.circle r={14} fill="none" stroke="var(--color-signal)" strokeWidth={1} style={{ scale: ring, opacity: ringOpacity }} />
      <motion.circle r={5} fill="var(--color-bg)" stroke="var(--color-signal)" strokeWidth={2} style={{ scale }} />
    </g>
  );
}

/** Dot positions from a detached path, so they always match the current `d`. */
function useCommitPoints(d: string) {
  return useMemo(() => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    const len = p.getTotalLength();
    return COMMITS.map((at) => {
      const pt = p.getPointAtLength(len * at);
      return { at, x: pt.x, y: pt.y };
    });
  }, [d]);
}

function CommitLine({ isRtl }: { isRtl: boolean }) {
  const narrow = useIsNarrow();
  const d = narrow ? LINE_PATH_MOBILE : LINE_PATH;
  const points = useCommitPoints(d);
  const progress = useMotionValue(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) {
      progress.set(1);
      return;
    }
    const controls = animate(progress, 1, { duration: 2.8, delay: INTRO + 0.35, ease: EASE_IN_OUT });
    return () => controls.stop();
  }, [progress, reduce]);

  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none"
      viewBox={narrow ? "0 0 390 844" : "0 0 1440 900"}
      // The phone route hugs the gutter: anchored there, a hero taller than the
      // drawing crops its empty side instead of the line.
      preserveAspectRatio={narrow ? "xMaxYMid slice" : "xMidYMid slice"}
      aria-hidden
      style={{ transform: isRtl ? "scaleX(-1)" : undefined }}
    >
      {/* Ghost track: where the line will go. */}
      <path d={d} fill="none" stroke="var(--color-border)" strokeWidth={1} />
      {/* Glow: faint wide strokes instead of an SVG blur filter. The stroke
          changes every frame while it draws, and Safari re-runs a blur over
          the whole hero each time (16 fps on Retina); plain strokes cost no
          more than the line itself. */}
      {GLOW_LAYERS.map((layer) => (
        <motion.path key={layer} d={d} className={`hero-glow ${layer}`} style={{ pathLength: progress }} />
      ))}
      <motion.path
        d={d}
        fill="none"
        stroke="var(--color-signal)"
        strokeWidth={1.75}
        strokeLinecap="round"
        style={{ pathLength: progress }}
      />
      {points.map((pt) => (
        <CommitDot key={pt.at} x={pt.x} y={pt.y} at={pt.at} progress={progress} />
      ))}
    </svg>
  );
}

// ── Rotating role ────────────────────────────────────────────────────────
function RoleRotator({ roles }: { roles: string[] }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || roles.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % roles.length), 2600);
    return () => clearInterval(id);
  }, [roles.length, reduce]);

  return (
    <span className="relative inline-grid align-bottom" style={{ perspective: 600 }}>
      {/* Every role stacked invisibly in one grid cell, so the box is as wide
          as the longest one and the layout never shifts between swaps. */}
      {roles.map((r) => (
        <span key={r} className="invisible col-start-1 row-start-1 whitespace-nowrap" aria-hidden>
          {r}
        </span>
      ))}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={roles[i]}
          className="col-start-1 row-start-1 whitespace-nowrap"
          style={{ color: "var(--color-text)", transformOrigin: "50% 100%" }}
          initial={{ opacity: 0, y: "0.4em", rotateX: 70 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          exit={{ opacity: 0, y: "-0.3em", rotateX: -50 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
        >
          {roles[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

// ── Headline word: rises out of a mask ───────────────────────────────────
function MaskWord({ children, delay }: { children: React.ReactNode; delay: number }) {
  return (
    <span className="hero-mask inline-flex items-center">
      <motion.span
        className="inline-flex items-center"
        initial={{ y: "108%" }}
        animate={{ y: "0%" }}
        transition={{ duration: 1.1, delay, ease: EASE_OUT }}
      >
        {children}
      </motion.span>
    </span>
  );
}

function PulseDot() {
  return (
    <span className="relative flex shrink-0 w-2 h-2">
      <span className="absolute inset-0 rounded-full animate-ping opacity-60" style={{ background: "var(--color-signal)" }} />
      <span className="relative w-2 h-2 rounded-full" style={{ background: "var(--color-signal)" }} />
    </span>
  );
}

// ── Avatar ───────────────────────────────────────────────────────────────
/** Rides the end of the name on wide screens, leads the page on narrow ones. */
function Avatar({ delay, lead = false }: { delay: number; lead?: boolean }) {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const [index, setIndex] = useState(0);
  const next = () => setIndex((n) => (n + 1) % AVATARS.length);

  // Cycles only while visible, and a click advances it by hand.
  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(next, 3800);
    return () => clearInterval(id);
  }, [inView, reduce]);

  // Not masked like the words: the accent ring sits outside the box and a
  // mask would shave it. It pops in on its own instead.
  return (
    <motion.span
      className="inline-flex shrink-0"
      initial={{ scale: 0, rotate: -40 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", duration: 0.9, bounce: 0.35, delay }}
    >
      <button
        type="button"
        onClick={next}
        className="hero-avatar"
        data-lead={lead || undefined}
        aria-label={t("nav.changeAvatar")}
        tabIndex={-1}
      >
        <span ref={ref} className="hero-avatar-face">
          <AnimatePresence initial={false}>
            <motion.img
              key={index}
              src={AVATARS[index]}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
              initial={{ opacity: 0, scale: 1.15, rotate: -6 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
            />
          </AnimatePresence>
        </span>
      </button>
    </motion.span>
  );
}

export default function AboutCard({
  about,
  resumeLink,
  linkedLink,
  GitHubLink,
  XLink,
  Email,
  customAboutEn,
  customAboutAr,
}: AboutCardProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const narrow = useIsNarrow();
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";
  const roles = t("about.titleCycle", { returnObjects: true }) as string[];

  // Scrolling away: the copy lifts and dims while the line stays put, which
  // gives the hero a sense of depth without a single extra element.
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end start"] });
  const copyY = useTransform(scrollYProgress, [0, 1], [0, -90]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);

  const [first, ...rest] = t("about.name").split(" ");
  const bioText = isRtl ? customAboutAr || t(about) : customAboutEn || t(about);

  const socials = [
    { href: GitHubLink, Icon: FaGithub, label: "GitHub" },
    { href: linkedLink, Icon: FaLinkedin, label: "LinkedIn" },
    { href: XLink, Icon: FaSquareXTwitter, label: "X / Twitter" },
    { href: Email, Icon: MdEmail, label: "Email" },
  ];

  const fadeUp = (delay: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay, ease: EASE_OUT },
  });

  return (
    <section
      id="AboutMe"
      ref={sectionRef}
      className="relative w-full min-h-[100svh] flex flex-col overflow-hidden"
    >
      {/* One soft light source, top corner, in the accent colour. */}
      <div
        className="absolute pointer-events-none -top-1/4 end-[-10%] w-[70vw] h-[70vw] max-w-[900px] max-h-[900px] rounded-full"
        style={{ background: "radial-gradient(circle, var(--color-signal-soft) 0%, transparent 62%)" }}
      />
      <CommitLine isRtl={isRtl} />

      <motion.div
        className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-16 pt-28 sm:pt-36 pb-28 flex flex-col justify-center gap-8 sm:gap-14"
        style={{ y: copyY, opacity: copyOpacity }}
      >
        {narrow ? (
          // Beside the name the avatar shrinks to a dot on a phone, so here it
          // leads, with the two labels stacked next to it.
          <div className="flex items-center gap-5">
            <Avatar lead delay={INTRO} />
            <motion.p {...fadeUp(INTRO + 0.1)} className="section-label hero-label flex flex-col gap-2">
              <span>{t("about.eyebrow")}</span>
              <span className="flex items-center gap-2.5">
                <PulseDot />
                <span>{t("about.location")}</span>
              </span>
            </motion.p>
          </div>
        ) : (
          <motion.p {...fadeUp(INTRO)} className="section-label flex items-center gap-3">
            <PulseDot />
            <span>{t("about.eyebrow")}</span>
            <span aria-hidden style={{ opacity: 0.5 }}>/</span>
            <span>{t("about.location")}</span>
          </motion.p>
        )}

        <h1 className="hero-name">
          {/* Real text for screen readers, in-page find and translation; the
              animated copy below is presentation only. */}
          <span className="sr-only">{t("about.name")}</span>
          <span className="block" aria-hidden>
            <MaskWord delay={INTRO + 0.05}>{first}</MaskWord>
          </span>
          <span className="flex items-center gap-[0.18em]" aria-hidden>
            <MaskWord delay={INTRO + 0.15}>{rest.join(" ")}</MaskWord>
            {!narrow && <Avatar delay={INTRO + 0.55} />}
          </span>
        </h1>

        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <motion.p
            {...fadeUp(INTRO + 0.6)}
            className="lg:col-span-5 text-2xl sm:text-3xl font-medium leading-snug"
            style={{ fontFamily: "var(--font-display)", color: "var(--color-muted)" }}
          >
            <span aria-hidden style={{ color: "var(--color-signal)" }}>
              {"/ "}
            </span>
            <RoleRotator roles={roles} />
          </motion.p>

          <div className="lg:col-span-6 lg:col-start-7 flex flex-col gap-7">
            <motion.p
              {...fadeUp(INTRO + 0.7)}
              className="text-base sm:text-lg leading-relaxed max-w-xl"
              style={{ color: "var(--color-muted)" }}
            >
              {bioText}
            </motion.p>

            <motion.div {...fadeUp(INTRO + 0.82)} className="flex flex-wrap items-center gap-3">
              <a
                href="#projects"
                className="btn-signal group inline-flex items-center gap-2.5 h-12 ps-6 pe-5 rounded-full text-sm font-semibold"
              >
                {t("about.ctaWork")}
                {/* The wrapper mirrors in RTL, so the inner nudge always
                    points "forward" without a second set of rules. */}
                <span className="flex rtl:-scale-x-100">
                  <FaArrowRight size={12} className="transition-transform duration-300 group-hover:translate-x-1" />
                </span>
              </a>
              <a
                href={resumeLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost inline-flex items-center gap-1.5 h-12 px-5 rounded-full text-sm font-semibold"
              >
                {t("about.resume")}
                <FiArrowUpRight size={15} className="rtl:-scale-x-100" />
              </a>

              <span className="hidden sm:block w-px h-6 mx-2" style={{ background: "var(--color-border)" }} />

              <div className="flex items-center gap-1">
                {socials.map(({ href, Icon, label }) => (
                  <a
                    key={label}
                    href={href}
                    target={href.startsWith("mailto") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="hero-social w-10 h-10 flex items-center justify-center rounded-full"
                  >
                    <Icon size={17} />
                  </a>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* Scroll cue: a hairline that keeps dripping downward. */}
      <motion.div
        className="absolute bottom-8 inset-x-0 mx-auto w-fit flex flex-col items-center gap-3 z-10"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: INTRO + 1.6, duration: 0.8 }}
      >
        <span className="section-label">{t("about.scroll")}</span>
        <span className="relative block w-px h-10 overflow-hidden" style={{ background: "var(--color-border)" }}>
          <span className="scroll-drip absolute inset-x-0 top-0 h-1/2" style={{ background: "var(--color-text)" }} />
        </span>
      </motion.div>
    </section>
  );
}
