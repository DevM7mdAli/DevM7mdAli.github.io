import { RING_R, layerYFor } from "./layout";

/**
 * Scroll → camera, as small pure functions so a later stage (a pinned section
 * with choreographed beats) can retime them without touching the scene.
 *
 *   progress (0..1, motion's useScroll on the stage, ["start end", "end start"])
 *     → focusForProgress → focus (fractional layer index, 0 = top layer)
 *     → cameraPose       → eye + target
 */

export const FOV = 34;

/**
 * The stretch of scroll progress over which the focus descends from the top
 * layer to the bottom one. Outside it the focus holds at the ends. With the
 * stage about one viewport tall, 0.28..0.7 is roughly "while the stage fills
 * most of the screen".
 */
export type ScrollTiming = { enter: number; exit: number };
export const SCROLL_TIMING: ScrollTiming = { enter: 0.28, exit: 0.7 };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function focusForProgress(
  p: number,
  layerCount: number,
  timing: ScrollTiming = SCROLL_TIMING,
) {
  if (layerCount <= 1) return 0;
  const t = clamp01((p - timing.enter) / (timing.exit - timing.enter));
  // Half linear, half smoothstep: settles gently at the ends without
  // rushing the middle layers past.
  const s = t * t * (3 - 2 * t);
  return (0.5 * t + 0.5 * s) * (layerCount - 1);
}

/** How strongly layer i is "active" for a fractional focus (0.28..1). */
export const layerActivity = (focus: number, i: number) =>
  Math.max(0.28, 1 - Math.abs(focus - i) * 0.72);

/** Camera distance at rest: close on wide stages, backed off on portrait so the rings fit. */
export function restDistance(aspect: number) {
  const tanH = Math.tan(((FOV / 2) * Math.PI) / 180) * Math.max(0.2, aspect);
  const fit = ((RING_R + 0.55) / tanH) * 1.02;
  return Math.max(11.2, fit);
}

/** Room between the top layer and the stage's top edge, in world units. */
const ROOM_ABOVE = 1.6;
/** The same below the bottom layer, where the caption and hint sit. */
const ROOM_BELOW = 2.7;

/**
 * The height the camera looks at. It starts with the top layer just under the
 * stage's top edge and ends with the bottom layer just above the caption, so
 * neither end of the scroll opens on an empty stage.
 */
export function targetY(focus: number, layerCount: number, rest: number) {
  const topLayer = layerYFor(0, layerCount);
  const halfView = rest * Math.tan(((FOV / 2) * Math.PI) / 180);
  const start = topLayer - halfView + ROOM_ABOVE;
  const end = -topLayer + halfView - ROOM_BELOW;
  // The whole stack fits with room to spare: hold still in between.
  if (start <= end) return (start + end) / 2;
  return lerp(start, end, layerCount > 1 ? focus / (layerCount - 1) : 0);
}

export type CameraInput = {
  /** Fractional layer index the camera looks at. */
  focus: number;
  layerCount: number;
  /** Orbit clock in seconds (slows while the visitor is exploring). Drives the slow orbit. */
  time: number;
  /** Raw scroll progress: a little extra orbit, so scrolling feels physical. */
  progress: number;
  /** Intro, eased 0..1: starts wide and high, settles into the orbit. */
  intro: number;
  aspect: number;
};

export type CameraPose = {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  distance: number;
};

export function cameraPose(input: CameraInput, out: CameraPose): CameraPose {
  const { focus, layerCount, time, progress, intro, aspect } = input;
  const theta = 0.6 + time * 0.07 + progress * 0.9;
  const rest = restDistance(aspect);
  const ty = lerp(0.35, targetY(focus, layerCount, rest), intro);
  // The eye rides with the focused layer, always above it, so that ring stays
  // open instead of flattening to a line. Backed off (portrait), it rides less.
  const ride = 0.9 * Math.min(1, 11.2 / rest + 0.15);
  const eyeY = lerp(0, layerYFor(focus, layerCount) * ride, intro);
  const dist = lerp(rest * 1.7, rest, intro);
  // Scales with distance, so the pitch is the same on every stage.
  const lift = dist * lerp(0.47, 0.277, intro);
  out.x = Math.sin(theta) * dist;
  out.z = Math.cos(theta) * dist;
  out.y = eyeY + lift;
  out.tx = 0;
  out.ty = ty;
  out.tz = 0;
  out.distance = dist;
  return out;
}

// ── Intro schedule (seconds from the first time the stage is in view) ─────

export const easeOut3 = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
/** A small overshoot, for things that pop in. */
export const easeOutBack = (x: number) => {
  const t = clamp01(x);
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const INTRO = {
  /** Camera settles over this long. */
  camera: 3.2,
  layerStagger: 0.15,
  layerDur: 1.1,
  /** Layers fall in from this far below. */
  layerDrop: 1.6,
  nodeDelay: 0.5,
  nodeDur: 0.8,
  threadDur: 1.6,
  threadStagger: 0.035,
  /** The tour starts once the intro has played. */
  tourDelay: 0.6,
};

export const layerIntro = (it: number, i: number) =>
  easeOut3((it - INTRO.layerStagger * i) / INTRO.layerDur);
export const nodeIntro = (it: number, layer: number) =>
  easeOutBack(
    (it - INTRO.nodeDelay - INTRO.layerStagger * layer) / INTRO.nodeDur,
  );
/** When threads start drawing: after the last layer's nodes have landed. */
export const threadsStart = (layerCount: number) =>
  INTRO.nodeDelay +
  INTRO.layerStagger * Math.max(0, layerCount - 1) +
  INTRO.nodeDur * 0.6;
export const tourStart = (layerCount: number) =>
  threadsStart(layerCount) + INTRO.threadDur + INTRO.tourDelay;
