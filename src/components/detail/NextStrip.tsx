import { useRef, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { FaArrowRight } from "react-icons/fa";
import { useNightNav } from "../../motion/useNightStage";
import SafeImg from "./SafeImg";
import "./detail.css";

type Props = {
  to: string;
  label: string;
  title: string;
  image?: string | null;
  color: string;
};

/** The way onward at the foot of a detail page: one big link, lit like the stage. */
export default function NextStrip({ to, label, title, image, color }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);
  useNightNav(ref);
  return (
    <Link ref={ref} to={to} className="dt-next" style={{ "--glow": color } as CSSProperties}>
      <span className="dt-next-copy">
        <span className="dt-next-label">{label}</span>
        <span className="dt-next-title">
          {title} <FaArrowRight className="dt-next-arrow" aria-hidden />
        </span>
      </span>
      <SafeImg src={image} />
    </Link>
  );
}
