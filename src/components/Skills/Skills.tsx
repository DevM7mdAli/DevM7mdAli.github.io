import { lazy, Suspense, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Reveal } from "../../motion/Reveal";
import SectionHeader from "../SectionHeader";
import { useStackModel } from "./stack/useStackModel";
import StackIndex from "./StackIndex";

// three.js and the scene ship in their own chunk (shared with the project walk).
const StackScene = lazy(() => import("./stack/StackScene"));

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Skills() {
  const { t } = useTranslation();
  const model = useStackModel();
  const reduce = useReducedMotion();
  const [webgl] = useState(hasWebGL);
  const use3d = webgl && !reduce;

  return (
    <section id="Skills" className="w-full" aria-labelledby="skills-title">
      {/* The anchor stays put; only the content rises in, so nav jumps measure
          the real position even before the reveal has played. */}
      <Reveal className="w-full flex flex-col gap-12 sm:gap-16">
        <SectionHeader
          id="skills-title"
          index="02"
          label={t("skills.label")}
          title={t("skills.title1")}
          titleMuted={t("skills.title2")}
          subtitle={t("skills.desc")}
        />
      </Reveal>
      {use3d ? (
        <Suspense fallback={<div className="stack-placeholder full-bleed" aria-hidden />}>
          <StackScene model={model} />
        </Suspense>
      ) : (
        <StackIndex model={model} />
      )}
    </section>
  );
}
