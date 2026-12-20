import type { MotionValue } from "motion/react";

/** What the 3D scene needs to know about one featured project. */
export type WalkStation = {
  id: string;
  title: string;
  /** Screenshot for the floating screen. null → the scene draws a monogram. */
  imageUrl: string | null;
  /** Accent hex (e.g. "#1D5CE6") for the screen's frame and light. */
  color: string;
};

/**
 * The contract between ProjectWalk (DOM, scroll, overlay) and WalkCanvas
 * (WebGL). WalkCanvas is the lazy chunk's default export.
 */
export type WalkCanvasProps = {
  stations: WalkStation[];
  /**
   * Scroll progress through the walk section, 0..1. Read it inside useFrame
   * with `progress.get()`; never mirror it into React state.
   */
  progress: MotionValue<number>;
  /** false while the section is off-screen: stop rendering frames. */
  active: boolean;
  /** Mirror which side of the line each screen hangs on. */
  isRtl: boolean;
  /** Phones / coarse pointers: lower DPR, fewer particles, lighter effects. */
  lowPower: boolean;
  /** Called once, after the first frame with every texture resolved or failed. */
  onReady?: () => void;
  /**
   * Where each station's copy block sits over the canvas, index-aligned with
   * `stations`, in fractions of the stage (0..1, y down). Read it per frame
   * with `.get()`. The scene frames each parked screen above its copy and
   * fades the line behind it. Missing entries fall back to an estimate.
   */
  copyRects?: MotionValue<(ViewportRect | null)[]>;
};

/** A box in fractions of the stage: x to the right, y down, 0..1. */
export type ViewportRect = { left: number; top: number; right: number; bottom: number };
