import type { Skill } from "../../lib/supabase";
import SkillIcon from "../Skills/SkillIcon";
import "./detail.css";

type Props = {
  skill: Skill;
  /** How many projects used it, with the sentence assistive tech reads. */
  count?: { value: number; label: string };
};

/** A tool as icon and name, set as text rather than a pill. */
export default function Tool({ skill, count }: Props) {
  return (
    <span className="dt-tool">
      <SkillIcon skill={skill} size={17} />
      <bdi>{skill.name}</bdi>
      {count && (
        <>
          <sup aria-hidden>{count.value}</sup>
          <span className="sr-only">, {count.label}</span>
        </>
      )}
    </span>
  );
}
