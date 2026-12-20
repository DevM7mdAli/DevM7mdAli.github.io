import { useEffect, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";

/** Things that act on click: the cursor leans in over these. */
const INTERACTIVE = "a, button, [role='button'], label, select, summary, [data-cursor='hover']";
/** Text fields keep the native I-beam; the custom cursor steps aside. */
const TEXT_FIELD = "input:not([type='checkbox']):not([type='radio']):not([type='submit']):not([type='button']), textarea, [contenteditable='true']";

type Mode = "default" | "hover" | "text";

/**
 * A two-part pointer: an ember arrow that sits exactly on the mouse, and a
 * dot that trails it on a spring and settles just behind the tip.
 *
 * Fine pointers only (mouse / trackpad); touch devices never mount it. All
 * movement goes through motion values, so moving the mouse never re-renders
 * React; state changes only when the hover mode flips.
 */
export default function Cursor() {
  // Mouse/trackpad only. Also off for "increase contrast" users, who often
  // rely on a large or high-contrast system cursor we would be hiding.
  const [enabled] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-contrast: more)").matches,
  );
  if (!enabled) return null;
  return <CursorInner />;
}

function CursorInner() {
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<Mode>("default");
  const [pressed, setPressed] = useState(false);

  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  // Reduced motion: the dot sticks to the arrow instead of trailing it.
  const spring = reduce ? { stiffness: 10000, damping: 1000 } : { stiffness: 520, damping: 34, mass: 0.6 };
  const dotX = useSpring(x, spring);
  const dotY = useSpring(y, spring);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("has-custom-cursor");

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      x.set(e.clientX);
      y.set(e.clientY);
      setVisible(true);
    };
    const onOver = (e: PointerEvent) => {
      const t = e.target as Element | null;
      const next: Mode = t?.closest?.(TEXT_FIELD) ? "text" : t?.closest?.(INTERACTIVE) ? "hover" : "default";
      setMode((m) => (m === next ? m : next));
    };
    const onLeave = () => setVisible(false);
    const onDown = () => setPressed(true);
    const onUp = () => setPressed(false);

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerover", onOver, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    return () => {
      root.classList.remove("has-custom-cursor");
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerover", onOver);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [x, y]);

  const shown = visible && mode !== "text";
  const arrowScale = pressed ? 0.86 : mode === "hover" ? 1.12 : 1;
  // Over a target the dot tucks in so it never covers the label being clicked.
  const dotScale = pressed ? 0.5 : mode === "hover" ? 0.55 : 1;

  return (
    <div aria-hidden className="site-cursor" style={{ opacity: shown ? 1 : 0 }}>
      {/* Dot: trails the pointer, rests just behind the arrow tip. */}
      <motion.span
        className="site-cursor-dot"
        style={{ x: dotX, y: dotY }}
        animate={{ scale: dotScale }}
        transition={{ type: "spring", stiffness: 400, damping: 26 }}
      />
      {/* Arrow: exact position, tip at the hotspot (top-left of the box). */}
      <motion.span className="site-cursor-arrow" style={{ x, y }}>
        <motion.svg
          width="26"
          height="26"
          viewBox="0 0 26 26"
          style={{ transformOrigin: "2px 2px", display: "block" }}
          animate={{ scale: arrowScale }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
        >
          <path
            d="M3 2.6 L23.2 10.2 Q24.6 10.8 23.2 11.5 L14.6 14.6 L11.5 23.2 Q10.8 24.6 10.2 23.2 Z"
            fill="var(--color-signal)"
            stroke="var(--color-bg)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </motion.svg>
      </motion.span>
    </div>
  );
}
