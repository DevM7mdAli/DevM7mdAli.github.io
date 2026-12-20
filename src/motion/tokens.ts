import type { Transition } from "motion/react";

/**
 * One motion vocabulary for the whole site. Every reveal, hover and intro
 * pulls from here so the page moves with a single voice instead of each
 * component inventing its own duration and curve.
 */

/** Fast start, long soft landing. The default for anything entering. */
export const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;

/** Symmetric curve for things that travel (line draws, camera moves). */
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

/** Scroll-into-view reveal: a short rise with a barely-there settle. */
export const REVEAL_SPRING: Transition = {
  type: "spring",
  duration: 0.8,
  bounce: 0.12,
};

/** Distance a revealed block travels, in px. */
export const REVEAL_DISTANCE = 36;

/** Gap between siblings in a staggered group, in seconds. */
export const STAGGER = 0.08;
