import { useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { useNightNav } from "../../motion/useNightStage";
import "./detail.css";

type Props = {
  src: string | null;
  /** Names the screen for assistive tech, and stands in if the image fails. */
  title: string;
  color: string;
  className?: string;
};

/**
 * A project's screen on the walk's night floor, lit in the project's colour.
 * It arrives turned away and faces the reader as it reaches the middle of the
 * viewport. Plain CSS 3D: these pages stay clear of the three.js chunk.
 *
 * Only `transform` changes per frame; the glow and floor are drawn once.
 */
export default function NightScreen({ src, title, color, className = "" }: Props) {
  const { t, i18n } = useTranslation();
  const side = i18n.dir(i18n.language) === "rtl" ? 1 : -1;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useNightNav(ref);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["center 0.92", "center 0.5"] });
  // The spring starts fully turned, so a stage that is already centred on
  // load still swings round instead of just being there.
  const turned = useTransform(scrollYProgress, [0, 1], [1, 0]);
  const turn = useSpring(turned, { stiffness: 90, damping: 24, mass: 0.6 });
  const transform = useTransform(turn, (v) =>
    reduce
      ? "translate(-50%, -50%)"
      : `translate(-50%, -50%) rotateX(${(v * 11).toFixed(2)}deg) rotateY(${(v * side * 22).toFixed(2)}deg) scale(${(1 - v * 0.1).toFixed(4)})`,
  );

  return (
    <div ref={ref} className={`dt-stage ${className}`} style={{ "--glow": color } as CSSProperties}>
      <div className="dt-stage-aura" aria-hidden />
      <div className="dt-stage-floor" aria-hidden />
      <svg className="dt-stage-line" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden>
        <path d="M-20 548C190 520 250 470 330 440S470 420 500 380" vectorEffect="non-scaling-stroke" />
      </svg>
      <motion.div className="dt-screen" style={{ transform }}>
        {src && failed !== src ? (
          <img src={src} alt={t("detail.screenshot", { title })} width={1600} height={1000} decoding="async" onError={() => setFailed(src)} />
        ) : (
          <span className="dt-screen-empty">{title}</span>
        )}
      </motion.div>
    </div>
  );
}
