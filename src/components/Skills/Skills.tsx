import { useTranslation } from "react-i18next";
import { Reveal } from "../../motion/Reveal";
import SectionHeader from "../SectionHeader";
import SkillsCarousel from "./SkillsCarousel";
import SkillStats from "./SkillStats";
import { useSkillRows } from "../../hooks/useSkills";
import "./skills.css";

export default function Skills() {
  const { t } = useTranslation();
  const rows = useSkillRows();

  // One figure per carousel row, labelled with that row's own name, so each
  // number is exactly the count of the thing beside it, and adding or renaming
  // a group in /manage flows through here without a code change.
  const stats = [
    ...rows.map((row) => ({ key: row.group.slug, value: row.skills.length, label: row.label })),
    { key: "curiosity", value: null, label: t("skills.stat.curiosity") },
  ];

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

        <SkillStats stats={stats} />

        <SkillsCarousel rows={rows} />
      </Reveal>
    </section>
  );
}
