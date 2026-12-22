import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { FaArrowLeft } from "react-icons/fa";
import "./detail.css";

/** First row of a detail page: the way back, and an optional note opposite. */
export default function DetailTop({ to, label, aside }: { to: string; label: string; aside?: ReactNode }) {
  return (
    <div className="dt-top">
      <Link to={to} className="dt-back">
        <FaArrowLeft size={11} aria-hidden />
        {label}
      </Link>
      {aside}
    </div>
  );
}
