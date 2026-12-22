import type { Experience, Project, Skill } from "../../lib/supabase";
import type { LabelledSkillRow } from "../../hooks/useSkills";

/** Light for a project with no `showcase_color` of its own: neutral steel. */
const FALLBACK_COLOR = "#5b6478";

export const projectColor = (p: Pick<Project, "showcase_color"> | undefined | null) =>
  p?.showcase_color?.trim() || FALLBACK_COLOR;

/** The bare screenshot when there is one, else the composed cover. */
export const projectScreen = (p: Project) => p.showcase_image_url || p.image_url;

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * First sentence, and whatever follows it. A break needs a full stop, a space
 * and a new sentence's first letter, so "Next.js and Vue" stays in one piece.
 */
export function splitLead(text: string | null | undefined): [lead: string, rest: string] {
  const [lead = "", ...rest] = (text ?? "")
    .trim()
    // Marked then split: a lookbehind would be a syntax error in Safari < 16.4.
    .replace(/([.!?؟])\s+(?=[A-Z0-9\u0600-\u06ff])/g, "$1\n")
    .split("\n");
  return [lead, rest.join(" ")];
}

/** Long names step down so a title never runs past two or three lines. */
export function titleSize(title: string): "xl" | "lg" | "md" {
  return title.length > 22 ? "md" : title.length > 12 ? "lg" : "xl";
}

export type ToolLayer = { key: string; label: string | null; tools: Skill[] };

/** A project's tools under the same layers as the Skills section, top down. */
export function toolLayers(skills: Skill[], rows: LabelledSkillRow[]): ToolLayer[] {
  // Named in the row first: that holds even if the bundled ids fall behind.
  const rowOf = (s: Skill) =>
    rows.find((r) => r.skills.some((x) => x.name === s.name)) ?? rows.find((r) => r.group.id === s.group_id);
  const layers: ToolLayer[] = rows
    .map((row) => ({
      key: row.group.slug,
      label: row.label,
      tools: skills.filter((s) => rowOf(s) === row),
    }))
    .filter((l) => l.tools.length > 0);
  const placed = new Set(layers.flatMap((l) => l.tools.map((s) => s.id)));
  const rest = skills.filter((s) => !placed.has(s.id));
  if (rest.length) layers.push({ key: "other", label: null, tools: rest });
  return layers;
}

export type Related = { project: Project; shared: Skill[] };

/** Projects sharing the most tools with this one; list order breaks ties. */
export function relatedProjects(project: Project, all: Project[], skip: string[], max = 3): Related[] {
  const mine = new Set(project.skills.map((s) => s.id));
  return all
    .filter((p) => p.id !== project.id && !skip.includes(p.id))
    .map((p) => ({ project: p, shared: p.skills.filter((s) => mine.has(s.id)) }))
    .filter((r) => r.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length)
    .slice(0, max);
}

/** Every tool used across a role's projects, most used first. */
export function toolCounts(projects: Project[]): { skill: Skill; count: number }[] {
  const map = new Map<string, { skill: Skill; count: number }>();
  for (const p of projects)
    for (const skill of p.skills) {
      const row = map.get(skill.id);
      if (row) row.count += 1;
      else map.set(skill.id, { skill, count: 1 });
    }
  return [...map.values()].sort((a, b) => b.count - a.count || a.skill.sort_order - b.skill.sort_order);
}

/**
 * Names are stored bilingually as "عربي | Latin". Where space is tight, show
 * the half that matches the reader's language.
 */
export function shortCompany(name: string, locale: string): string {
  const parts = name.split("|").map((s) => s.trim()).filter(Boolean);
  const arabic = (s: string) => /[\u0600-\u06ff]/.test(s);
  return parts.find((s) => arabic(s) === (locale === "ar")) ?? parts[0] ?? name;
}

/** Months since year 0, from a `date` column (UTC midnight). */
const monthOf = (date: string | Date) => {
  const d = new Date(date);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};

/** Length of a role, counting both its first and last month. */
export function roleLength(e: Pick<Experience, "start_date" | "end_date">, now = new Date()) {
  const months = Math.max(1, monthOf(e.end_date ?? now) - monthOf(e.start_date) + 1);
  return { years: Math.floor(months / 12), months: months % 12 };
}

export type CareerBar = {
  exp: Experience;
  /** Percent of the track, from its start edge. */
  start: number;
  width: number;
};
export type Career = { bars: CareerBar[]; years: { year: number; at: number }[] };

/** Lays every role on one time axis; CareerTimeline stacks those that collide. */
export function careerLayout(all: Experience[], now = new Date()): Career {
  if (all.length === 0) return { bars: [], years: [] };
  const roles = [...all].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const from = monthOf(roles[0].start_date) - 2;
  const to = monthOf(now) + 1;
  const span = Math.max(1, to - from);
  const bars = roles.map((exp) => {
    const s = monthOf(exp.start_date);
    const e = exp.end_date ? Math.min(to, monthOf(exp.end_date) + 1) : to;
    const width = ((e - s) / span) * 100;
    return { exp, start: ((s - from) / span) * 100, width };
  });
  const years: Career["years"] = [];
  for (let y = Math.ceil(from / 12); y * 12 < to; y++) years.push({ year: y, at: ((y * 12 - from) / span) * 100 });
  return { bars, years };
}

