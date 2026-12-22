import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion, useScroll } from "motion/react";
import type { ToolLayer } from "./model";
import Tool from "./Tool";
import "./project.css";

/**
 * How a project was built, top layer down, as commits on one line. The line
 * draws itself as the list is read; only its `transform` changes.
 */
export default function BuildSpine({ layers }: { layers: ToolLayer[] }) {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  // Tracks the reading line, a little above the foot of the viewport.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.82", "end 0.82"] });

  return (
    <div ref={ref} className="dt-spine">
      <span className="dt-spine-line" aria-hidden>
        <motion.span style={{ scaleY: reduce ? 1 : scrollYProgress }} />
      </span>
      <ol>
        {layers.map((layer) => (
          <li key={layer.key}>
            <span className="dt-spine-layer">{layer.label ?? t("detail.otherTools")}</span>
            <span className="dt-tools">
              {layer.tools.map((skill) => (
                <Tool key={skill.id} skill={skill} />
              ))}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
