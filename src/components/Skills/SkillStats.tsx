import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { EASE_OUT, REVEAL_DISTANCE, REVEAL_SPRING, STAGGER } from "../../motion/tokens";

export type SkillStat = {
  key: string;
  /** A count, or null for the open-ended "∞" figure. */
  value: number | null;
  label: string;
};

// Western digits in both locales on purpose: the figures sit in the display
// face next to the "02" chapter number, and Space Grotesk has no Arabic-Indic
// digits, so formatting them per locale would drop to a different typeface.
const fmt = new Intl.NumberFormat("en-US", { minimumIntegerDigits: 2 });

/**
 * A number that counts up once, the first time it is seen. The motion value is
 * rendered straight into the DOM, so the count never re-renders React; the
 * screen reader gets the final figure from a separate hidden node rather than
 * hearing every intermediate value.
 */
function CountUp({ value, start, delay }: { value: number; start: boolean; delay: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => fmt.format(Math.round(v)));

  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    if (!start) return;
    // Same length and curve as the header rule drawing in above it, so the
    // strip finishes settling with the header rather than after it.
    const controls = animate(mv, value, { duration: 1.2, ease: EASE_OUT, delay });
    return () => controls.stop();
  }, [mv, value, start, delay, reduce]);

  return (
    <>
      <motion.span aria-hidden>{text}</motion.span>
      <span className="sr-only">{value}</span>
    </>
  );
}

export default function SkillStats({ stats }: { stats: SkillStat[] }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDListElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });

  return (
    <dl
      ref={ref}
      className="skill-stats"
      aria-label={t("skills.statsLabel")}
      style={{ ["--stat-count" as string]: Math.min(stats.length, 4) }}
    >
      {stats.map((s, i) => (
        <motion.div
          key={s.key}
          className="skill-stat"
          initial={{ opacity: 0, y: REVEAL_DISTANCE / 2 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ ...REVEAL_SPRING, delay: i * STAGGER }}
        >
          <dt className="section-label">{s.label}</dt>
          <dd className="skill-stat-value" data-open={s.value === null || undefined}>
            {s.value === null ? "∞" : <CountUp value={s.value} start={inView} delay={i * STAGGER} />}
          </dd>
        </motion.div>
      ))}
    </dl>
  );
}
