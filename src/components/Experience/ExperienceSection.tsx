import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { FaArrowRight } from "react-icons/fa";
import { Reveal } from "../../motion/Reveal";
import { REVEAL_DISTANCE, REVEAL_SPRING, STAGGER } from "../../motion/tokens";
import SectionHeader from "../SectionHeader";
import { fetchExperiences, type Locale, type Experience } from "../../lib/supabase";
import { formatMonthYear } from "../../utils/date";
import CompanyLogo from "./CompanyLogo";
import "./experience.css";

const PAGE_SIZE = 3;

// The chrome line's tip rides this horizontal reading line: the line reaches a
// role exactly as that role crosses ~60% of the viewport height.
const READ_LINE = 0.62;

function Dates({ exp, locale }: { exp: Experience; locale: string }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="exp-when-start">{formatMonthYear(exp.start_date, locale)}</span>
      <span className="exp-when-sep" aria-hidden>
        —
      </span>
      <span className="sr-only"> – </span>
      <span className="exp-when-end" data-current={exp.is_current || undefined}>
        {exp.end_date ? formatMonthYear(exp.end_date, locale) : t("experience.present")}
      </span>
    </>
  );
}

function ExperienceRow({ exp, order, locale }: { exp: Experience; order: number; locale: string }) {
  const { t } = useTranslation();

  return (
    <motion.li
      className="exp-row card-press"
      data-current={exp.is_current || undefined}
      initial={{ opacity: 0, y: REVEAL_DISTANCE }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ ...REVEAL_SPRING, delay: (order % PAGE_SIZE) * STAGGER }}
    >
      {/* Wide screens: dates and place sit in their own column, ahead of the line. */}
      <div className="exp-when" aria-hidden>
        <p className="exp-when-dates">
          <Dates exp={exp} locale={locale} />
        </p>
        {exp.location && <p className="exp-when-place">{exp.location}</p>}
      </div>

      <div className="exp-node" aria-hidden>
        <span className="exp-dot" />
      </div>

      <div className="exp-entry">
        {/* Phones: the same facts as one line above the company. The wide
            column above is aria-hidden, so this is the copy assistive tech
            reads on every screen size. */}
        <p className="exp-meta">
          <Dates exp={exp} locale={locale} />
          {exp.location && (
            <>
              <span className="sr-only">, </span>
              <span className="exp-meta-place">{exp.location}</span>
            </>
          )}
        </p>

        <div className="exp-head">
          <span aria-hidden className="exp-logo">
            <CompanyLogo name={exp.company_name} logo_url={exp.company_logo_url} size={40} />
          </span>
          <h3 className="exp-title">
            {/* One semantic link stretched over the row: the whole surface
                leads to the role's page. */}
            <Link
              to={`/experience/${exp.slug}`}
              className="card-stretch"
              aria-label={`${exp.company_name}, ${exp.role}`}
            >
              {exp.company_name}
            </Link>
          </h3>
          {exp.is_current && (
            <span className="exp-current">
              <span className="exp-current-dot" aria-hidden />
              {t("experience.current")}
            </span>
          )}
        </div>

        <div className="exp-body">
          <p className="exp-role">{exp.role}</p>
          {exp.description && <p className="exp-desc">{exp.description}</p>}
          <span className="card-cue exp-cue" aria-hidden>
            {t("experience.viewRole")}
            <FaArrowRight className="card-cue-arrow" size={10} />
          </span>
        </div>

      </div>
    </motion.li>
  );
}

function TimelineSkeleton() {
  return (
    <div className="exp-timeline" aria-hidden>
      <div className="exp-rail">
        <span className="exp-rail-track" />
      </div>
      <ol className="exp-list">
        {Array.from({ length: PAGE_SIZE }, (_, i) => (
          <li key={i} className="exp-row is-skeleton">
            <div className="exp-when">
              <span className="exp-bone" style={{ width: "6.5rem" }} />
              <span className="exp-bone" style={{ width: "4.5rem" }} />
            </div>
            <div className="exp-node">
              <span className="exp-dot" />
            </div>
            <div className="exp-entry">
              <span className="exp-bone exp-meta" style={{ width: "9rem" }} />
              <div className="exp-head">
                <span className="exp-bone" style={{ width: 40, height: 40, borderRadius: 10 }} />
                <span className="exp-bone" style={{ width: "min(14rem, 60%)", height: "1.4rem" }} />
              </div>
              <span className="exp-bone" style={{ width: "min(32rem, 90%)", marginTop: "1.1rem" }} />
              <span className="exp-bone" style={{ width: "min(24rem, 70%)" }} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Document-space top of an element, from layout offsets, so in-flight
 *  entrance transforms (the section's Reveal, the rows' rise) don't skew it. */
function docTop(el: HTMLElement) {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

/** The list and its scroll-drawn commit line. */
function Timeline({ experiences, locale }: { experiences: Experience[]; locale: Locale }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const reduce = useReducedMotion();

  const shown = experiences.slice(0, visible);
  const hasMore = visible < experiences.length;

  // ── Scroll-drawn commit line ───────────────────────────────────────────
  // Progress runs 0→1 as the rail passes the reading line, so the tip of the
  // chrome stroke always sits on that line, and each role's dot lights as the
  // tip reaches it. Geometry is measured only when the layout changes; per
  // scroll frame it is plain arithmetic on scrollY, and lighting is a data
  // attribute written straight to the DOM, so scrolling never re-renders
  // React or reads layout.
  //
  // Progress is derived here rather than with useScroll({ target }) because
  // "load more" grows the rail without scrolling, and a target-based progress
  // only refreshes on the next scroll: the line would overshoot until then.
  const railRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const geo = useRef({ top: 0, height: 1, stops: [] as number[] });
  const progress = useMotionValue(reduce ? 1 : 0);
  const railHeight = useMotionValue(0);
  const { scrollY } = useScroll();

  const tipY = useTransform(() => progress.get() * railHeight.get());
  const tipOpacity = useTransform(progress, [0, 0.02, 0.97, 1], [0, 1, 1, 0]);

  const update = useCallback(() => {
    const { top, height, stops } = geo.current;
    const p = reduce
      ? 1
      : Math.min(1, Math.max(0, (scrollY.get() + window.innerHeight * READ_LINE - top) / height));
    progress.set(p);
    const rows = listRef.current?.children;
    if (!rows) return;
    stops.forEach((at, i) => rows[i]?.toggleAttribute("data-lit", p >= at - 0.001));
  }, [reduce, scrollY, progress]);

  // Rail position and each dot's place along it, as a fraction of its height.
  // Re-measured whenever the list or the window changes size.
  useLayoutEffect(() => {
    const rail = railRef.current;
    const list = listRef.current;
    if (!rail || !list) return;

    const measure = () => {
      const top = docTop(rail);
      const height = rail.offsetHeight || 1;
      const stops = Array.from(list.children).map((li) => {
        const dot = li.querySelector<HTMLElement>(".exp-dot");
        const y = dot ? docTop(dot) + dot.offsetHeight / 2 : docTop(li as HTMLElement);
        return (y - top) / height;
      });
      geo.current = { top, height, stops };
      railHeight.set(height);
      update();
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [shown.length, update, railHeight]);

  useMotionValueEvent(scrollY, "change", update);

  // After "load more", keyboard focus moves to the first new role instead of
  // staying on a button that has just been pushed further down the page.
  const focusFrom = useRef<number | null>(null);
  useEffect(() => {
    const at = focusFrom.current;
    if (at === null) return;
    focusFrom.current = null;
    const link = listRef.current?.children[at]?.querySelector<HTMLElement>(".card-stretch");
    link?.focus({ preventScroll: true });
  }, [shown.length]);

  const loadMore = () => {
    focusFrom.current = visible;
    setVisible((v) => v + PAGE_SIZE);
  };

  return (
    <div className="exp-timeline">
      <div className="exp-rail" ref={railRef} aria-hidden>
        <span className="exp-rail-track" />
        <motion.span className="exp-rail-fill" style={{ scaleY: progress }} />
        {!reduce && <motion.span className="exp-rail-tip" style={{ y: tipY, opacity: tipOpacity }} />}
      </div>

      <ol className="exp-list" ref={listRef} aria-labelledby="experience-title">
        {shown.map((exp, i) => (
          <ExperienceRow key={exp.id} exp={exp} order={i} locale={locale} />
        ))}
      </ol>

      <div className="exp-foot">
        {/* The line ends on an open commit: there is always more on /experience. */}
        <div className="exp-node" aria-hidden>
          <span className="exp-dot is-open" />
        </div>
        <div className="exp-foot-body">
          {hasMore ? (
            <>
              <button
                type="button"
                onClick={loadMore}
                className="btn-ghost inline-flex items-center gap-2.5 h-11 px-6 rounded-full text-sm font-semibold"
              >
                {t("experience.loadMore")}
                <span className="exp-foot-plus" aria-hidden>
                  +
                </span>
              </button>
              <p className="exp-count" aria-live="polite">
                {t("experience.showing", { shown: shown.length, total: experiences.length })}
              </p>
            </>
          ) : (
            <Link
              to="/experience"
              className="btn-ghost inline-flex items-center gap-2.5 h-11 px-6 rounded-full text-sm font-semibold"
            >
              {t("experience.viewFullTimeline")}
              <FaArrowRight className="exp-aside-arrow" size={11} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ExperienceSection() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "ar" ? "ar" : "en") as Locale;

  const { data: experiences = [], isLoading } = useQuery<Experience[]>({
    queryKey: ["experiences", locale],
    queryFn: () => fetchExperiences(locale),
    staleTime: 1000 * 60 * 5,
  });

  return (
    <section id="experience" className="w-full" aria-labelledby="experience-title">
      {/* The anchor stays put; only the content rises in, so nav jumps measure
          the real position even before the reveal has played. */}
      <Reveal className="w-full flex flex-col gap-12 sm:gap-16">
        <SectionHeader
          id="experience-title"
          index="03"
          label={t("experience.label")}
          title={t("experience.title")}
          subtitle={t("experience.subtitle")}
          aside={
            <Link to="/experience" className="exp-aside-link">
              {t("experience.viewFullTimeline")}
              <FaArrowRight className="exp-aside-arrow" size={10} aria-hidden />
            </Link>
          }
        />

        {isLoading ? (
          <TimelineSkeleton />
        ) : experiences.length === 0 ? (
          <p className="exp-empty">{t("experience.empty")}</p>
        ) : (
          <Timeline experiences={experiences} locale={locale} />
        )}
      </Reveal>
    </section>
  );
}
