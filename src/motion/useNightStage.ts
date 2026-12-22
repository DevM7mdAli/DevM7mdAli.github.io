import { useEffect, type RefObject } from "react";
import { useScroll, useTransform, type MotionValue } from "motion/react";
import { useUIStore } from "../stores/uiStore";

/** Where the compact nav pill's middle sits, in px from the top. */
const NAV_LINE = 37;

/** Stages currently under the nav. A set, so one unmounting can't clear another. */
const underNav = new Set<Element>();
function setUnderNav(el: Element, on: boolean) {
  if (on) underNav.add(el);
  else underNav.delete(el);
  document.documentElement.toggleAttribute("data-night-nav", underNav.size > 0);
}

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** Side margin of the panel at its narrowest / at rest for unpinned stages. */
const INSET_VW = 3.2;
const REST_VW = 1.4;

/**
 * How a night scene sits in the light theme. The 3D stages stay dark in both
 * themes; on paper a full-width black band meets the page with a hard line, so
 * there the stage is a rounded panel that widens as it takes the screen and
 * draws back in as it leaves.
 *
 * - `pinned`: the stage fills the screen while it's pinned inside `target`, so
 *   the panel opens all the way to the edges.
 * - otherwise it never covers the page, so it keeps a slim margin and corners.
 *
 * Returns a `clip-path` for the stage. Clipping (rather than resizing) leaves
 * the canvas size, the measured copy and pointer coordinates alone. Dark theme:
 * no clip. Includes `useNightNav`.
 */
export function useNightStage(
  target: RefObject<HTMLElement | null>,
  { pinned }: { pinned: boolean },
): MotionValue<string> {
  const light = useUIStore((s) => s.theme === "light");

  const { scrollYProgress } = useScroll({
    target,
    offset: pinned
      ? ["start end", "start start", "end end", "end start"]
      : ["start end", "center center", "end start"],
  });

  const clipPath = useTransform(scrollYProgress, (p) => {
    if (!light) return "none";
    // Offsets split progress evenly: the first span is entering, the last leaving.
    const spans = pinned ? 3 : 2;
    const entered = Math.min(1, p * spans);
    const left = Math.max(0, p * spans - (spans - 1));
    // 0 = off screen, 1 = settled; the same shape on the way in and out.
    const settled = Math.min(entered, 1 - left);
    if (pinned && settled >= 1) return "none";
    // Holds narrow a moment, then opens. A pinned stage opens late and squares
    // its corners only in the last stretch, so no straight edge shows while
    // there is still page around it.
    const x = Math.max(0, (settled - 0.25) / 0.75);
    const narrow = pinned ? 1 - x * x : 1 - smooth(x);
    const rest = pinned ? 0 : REST_VW;
    const inset = rest + (INSET_VW - rest) * narrow;
    const radius = pinned ? Math.min(1, (1 - settled) / 0.12) : 1;
    return `inset(0 ${inset.toFixed(3)}vw round calc(${radius.toFixed(3)} * clamp(24px, 2.8vw, 40px)))`;
  });

  useNightNav(target);

  return clipPath;
}

/** Flags <html> while a dark scene is under the nav, so the pill goes dark too. */
export function useNightNav(target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = target.current;
    if (!el) return;
    let io: IntersectionObserver;
    const watch = () => {
      io?.disconnect();
      // A one-pixel line across the nav pill.
      const below = Math.max(0, window.innerHeight - NAV_LINE - 1);
      io = new IntersectionObserver(([e]) => setUnderNav(el, e.isIntersecting), {
        rootMargin: `-${NAV_LINE}px 0px -${below}px 0px`,
      });
      io.observe(el);
    };
    watch();
    window.addEventListener("resize", watch);
    return () => {
      window.removeEventListener("resize", watch);
      io.disconnect();
      setUnderNav(el, false);
    };
  }, [target]);
}
