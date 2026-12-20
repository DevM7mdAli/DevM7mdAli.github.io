import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  type MotionValue,
} from "motion/react";
import type { Skill } from "../../lib/supabase";
import type { LabelledSkillRow } from "../../hooks/useSkills";
import SkillIcon from "./SkillIcon";

// The icon reads its colour from --skill-tone, which the chip resolves to a
// quiet neutral at rest and to the stored brand colour (--brand) on hover. The
// rows stay calm as a whole and each tool still gets its colour on approach.
const TONE = "var(--skill-tone)";

function Chip({ skill, repeat }: { skill: Skill; repeat: boolean }) {
  return (
    <div
      className="skill-chip"
      data-repeat={repeat || undefined}
      style={{ ["--brand" as string]: skill.color }}
    >
      <SkillIcon skill={{ ...skill, color: TONE }} size={20} />
      <span className="skill-chip-name">{skill.name}</span>
    </div>
  );
}

// ── Repetition count ──────────────────────────────────────────────────────
// The track scrolls exactly ONE set per cycle, from translateX(0) to
// translateX(-100%/reps). For the loop to stay gap-free the track must be wider
// than twice the widest viewport we care about (2560 px), at every point in
// the cycle. Chip widths vary with the name, so the set width is estimated from
// a deliberately low per-character figure: underestimating only adds a rep.
const TARGET_W = 2 * 2560;
const chipEstimate = (s: Skill) => 76 + s.name.length * 7;

function MarqueeRow({ row, index, skew }: { row: LabelledSkillRow; index: number; skew?: MotionValue<number> }) {
  const setWidth = Math.max(1, row.skills.reduce((w, s) => w + chipEstimate(s), 0));
  const reps = Math.max(3, Math.ceil(TARGET_W / setWidth) + 1);
  const items = Array.from({ length: reps }, () => row.skills).flat();
  const scrollEnd = `${-(100 / reps).toFixed(6)}%`;

  // Right-moving rows mirror the whole shell and counter-mirror each chip, so
  // every row runs the same reliable keyframe from translateX(0).
  const isRight = row.group.direction !== "left";
  const labelId = `skills-row-${row.group.slug}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="skills-row-head">
        <span className="section-label" id={labelId}>
          <span className="skills-row-index" aria-hidden>
            {String(index + 1).padStart(2, "0")}
          </span>
          {row.label}
        </span>
      </div>

      {/* The animated track is decoration: it repeats each tool several times
          over. Assistive tech gets the plain list instead, once. */}
      <ul className="sr-only" aria-labelledby={labelId}>
        {row.skills.map((s) => (
          <li key={s.id}>{s.name}</li>
        ))}
      </ul>

      {/* dir="ltr" keeps the physical layout the keyframe assumes in Arabic. */}
      <div className={isRight ? "skills-marquee is-reversed" : "skills-marquee"} dir="ltr" aria-hidden>
        <motion.div className="skills-marquee-wrap" style={skew ? { skewX: skew } : undefined}>
          <div
            className="skills-marquee-track"
            style={
              {
                animationDuration: `${row.group.speed_s}s`,
                "--scroll-end": scrollEnd,
              } as React.CSSProperties
            }
          >
            {items.map((s, i) => (
              <Chip key={`${s.id}-${i}`} skill={s} repeat={i >= row.skills.length} />
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/**
 * A slight lean in the direction of travel while the page is scrolled fast.
 * One scroll subscription for all rows, springs back to upright at rest, and
 * is clamped to a few degrees so it reads as momentum rather than a wobble.
 */
function useScrollSkew() {
  const { scrollY } = useScroll();
  const velocity = useVelocity(scrollY);
  const smooth = useSpring(velocity, { damping: 50, stiffness: 400 });
  return useTransform(smooth, [-2500, 0, 2500], [-2.5, 0, 2.5]);
}

export default function SkillsCarousel({ rows }: { rows: LabelledSkillRow[] }) {
  const skew = useScrollSkew();
  const reduce = useReducedMotion();

  return (
    <div className="full-bleed flex flex-col gap-10 select-none">
      {rows.map((row, i) => (
        <MarqueeRow key={row.group.slug} row={row} index={i} skew={reduce ? undefined : skew} />
      ))}
    </div>
  );
}
