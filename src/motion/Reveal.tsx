import { motion, type HTMLMotionProps } from "motion/react";
import { REVEAL_DISTANCE, REVEAL_SPRING, STAGGER } from "./tokens";

type RevealTag = "div" | "section" | "header" | "footer" | "li" | "ul" | "p" | "span" | "h2";

type RevealProps = Omit<HTMLMotionProps<"div">, "initial" | "whileInView" | "viewport"> & {
  as?: RevealTag;
  delay?: number;
  /** Travel distance in px. 0 gives a pure fade. */
  y?: number;
  /** Replay every time it re-enters instead of only the first time. */
  repeat?: boolean;
};

/**
 * The site's single scroll-into-view entrance. Reduced-motion users get the
 * fade without the travel, via the root <MotionConfig reducedMotion="user">.
 */
export function Reveal({
  as = "div",
  delay = 0,
  y = REVEAL_DISTANCE,
  repeat = false,
  transition,
  ...rest
}: RevealProps) {
  const Tag = motion[as] as typeof motion.div;
  return (
    <Tag
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: !repeat, margin: "0px 0px -12% 0px" }}
      transition={{ ...REVEAL_SPRING, delay, ...transition }}
      {...rest}
    />
  );
}

/** Parent for a staggered group: children use `revealItem` as variants. */
export const revealGroup = {
  hidden: {},
  visible: { transition: { staggerChildren: STAGGER } },
};

export const revealItem = {
  hidden: { opacity: 0, y: REVEAL_DISTANCE },
  visible: { opacity: 1, y: 0, transition: REVEAL_SPRING },
};
