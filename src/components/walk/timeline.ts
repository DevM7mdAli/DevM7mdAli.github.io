/**
 * The walk's single source of truth for "where are we". Both the WebGL scene
 * (camera position) and the DOM overlay (which project's copy is showing)
 * read scroll progress through these functions, so the two can never drift.
 *
 * Units: `p` is scroll progress through the walk section, 0..1.
 * `s` is a position along the path in *station units*: station i sits at
 * s = i. Negative s is the approach before the first station, s > n - 1 the
 * run-out after the last.
 */

/** Where the camera starts and ends, in station units. */
export const S_START = -0.85;
export const S_END_OVERSHOOT = 0.55;

/** Share of the scroll spent on the approach and the run-out. */
const INTRO = 0.1;
const OUTRO = 0.08;

/** Share of each station's slot spent parked at it (the rest is travel). */
const HOLD = 0.5;

export type Keyframe = { p: number; s: number };

/** Piecewise path: approach → (hold, travel) × n → run-out. */
export function buildKeyframes(n: number): Keyframe[] {
  if (n <= 0) return [{ p: 0, s: 0 }, { p: 1, s: 0 }];
  const span = 1 - INTRO - OUTRO;
  // n holds and n - 1 travels share the middle span. A travel is weighted the
  // same as a hold so the pacing feels even.
  const units = n * HOLD + (n - 1) * (1 - HOLD);
  const unit = span / Math.max(units, HOLD);
  const frames: Keyframe[] = [{ p: 0, s: S_START }];
  let p = INTRO;
  for (let i = 0; i < n; i++) {
    frames.push({ p, s: i }); // arrive
    p += HOLD * unit;
    frames.push({ p, s: i }); // leave
    if (i < n - 1) p += (1 - HOLD) * unit;
  }
  frames.push({ p: 1, s: n - 1 + S_END_OVERSHOOT });
  return frames;
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Target position along the path for a scroll progress. */
export function pathPositionAt(frames: Keyframe[], p: number): number {
  const x = Math.min(1, Math.max(0, p));
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    if (x <= b.p) {
      const t = b.p === a.p ? 1 : (x - a.p) / (b.p - a.p);
      return a.s + (b.s - a.s) * easeInOutCubic(t);
    }
  }
  return frames[frames.length - 1].s;
}

export type StationState = {
  /** Nearest station, or -1 during the approach before the first one. */
  index: number;
  /** 1 while parked at the station, falling to 0 halfway to the next. */
  focus: number;
};

export function stationAt(frames: Keyframe[], n: number, p: number): StationState {
  const s = pathPositionAt(frames, p);
  if (n === 0) return { index: -1, focus: 0 };
  const index = Math.min(n - 1, Math.max(0, Math.round(s)));
  if (s < -0.5) return { index: -1, focus: 0 };
  const dist = Math.abs(s - index);
  return { index, focus: Math.max(0, 1 - dist * 2) };
}

/** Scroll progress at the middle of station i's hold, for jump links. */
export function progressForStation(frames: Keyframe[], i: number): number {
  const arrive = frames[1 + i * 2];
  const leave = frames[2 + i * 2];
  if (!arrive || !leave) return 0;
  return (arrive.p + leave.p) / 2;
}

/** Section height in vh: enough scroll for each station to breathe. */
export function sectionHeightVh(n: number, compact: boolean): number {
  const perStation = compact ? 90 : 130;
  return 100 + Math.max(1, n) * perStation + (compact ? 40 : 70);
}
