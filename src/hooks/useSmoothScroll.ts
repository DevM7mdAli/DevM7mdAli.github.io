import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

let instance: Lenis | null = null;

/** The live Lenis instance, for code that needs to scroll programmatically. */
export const getLenis = () => instance;

/**
 * Inertial smooth scrolling for the public pages. It runs on native scroll
 * (Lenis only eases the position), so position: sticky, IntersectionObserver
 * and motion's useScroll keep working unchanged. Not mounted on /manage, where
 * drag-and-drop needs raw wheel input. Skipped entirely for reduced motion.
 */
export function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({
      lerp: 0.1,
      // Lenis intercepts in-page anchor clicks so nav links glide too; the
      // offset clears the fixed nav pill.
      anchors: { offset: -88 },
    });
    instance = lenis;

    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      instance = null;
    };
  }, []);
}
