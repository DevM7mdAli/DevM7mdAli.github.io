import type { QueryClient } from "@tanstack/react-query";
import i18n from "@/i18n";
import { supabase, type ProjectCategory, type Skill, type SkillGroup } from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";

/*
 * Writes for the skills, layers (skill_groups) and categories screens.
 *
 * Reads reuse the shared fetchers in src/lib/supabase.ts (same query keys as
 * the overview and the palette). Writes live here because they need two
 * things the shared helpers don't give:
 *
 *  - Every write asks for the affected rows back (`.select("id")`). Supabase
 *    reports an UPDATE or DELETE that RLS filtered out as a success with zero
 *    rows, which would otherwise look saved. Zero rows is treated as failure.
 *  - A unique violation (duplicate slug) is surfaced as a typed error so the
 *    form can put it on the right field.
 */

export class WriteError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "WriteError";
  }
}

type PgError = { message: string; code?: string } | null;

const t = () => i18n.getFixedT(null, "cms");

function check<T>(res: { data: T[] | null; error: PgError }): T[] {
  if (res.error) throw new WriteError(res.error.message, res.error.code);
  if (!res.data || res.data.length === 0) throw new WriteError(t()("skills.errors.noRows"), "NO_ROWS");
  return res.data;
}

export const isUniqueViolation = (err: unknown) => err instanceof WriteError && err.code === "23505";

// Explicit column lists (not "*") for the rows a write returns.
const SKILL_COLUMNS = "id,name,group_id,icon_key,icon_url,color,sort_order,is_visible";
const LAYER_COLUMNS = "id,slug,name_en,name_ar,sort_order,direction,speed_s";
const CATEGORY_COLUMNS = "id,slug,name_en,name_ar";

/* ── Skills ─────────────────────────────────────────────── */

export type SkillInput = {
  name: string;
  group_id: number | null;
  icon_key: string | null;
  icon_url: string | null;
  color: string;
  sort_order: number;
  is_visible: boolean;
};

export async function insertSkill(input: SkillInput): Promise<Skill> {
  const res = await supabase.from("skills").insert(input).select(SKILL_COLUMNS);
  return check<Skill>(res as never)[0];
}

export async function patchSkill(id: string, input: Partial<SkillInput>): Promise<void> {
  check(await supabase.from("skills").update(input).eq("id", id).select("id"));
}

export type Placement = { id: string; group_id: number | null; sort_order: number };

/**
 * Writes only group_id + sort_order, so a drag never clobbers the rest of a
 * skill. One request per changed row (PostgREST has no bulk UPDATE by id).
 */
export async function placeSkills(placements: Placement[]): Promise<void> {
  const results = await Promise.all(
    placements.map(({ id, group_id, sort_order }) =>
      supabase.from("skills").update({ group_id, sort_order }).eq("id", id).select("id"),
    ),
  );
  results.forEach((r) => check(r));
}

export async function removeSkill(id: string): Promise<void> {
  check(await supabase.from("skills").delete().eq("id", id).select("id"));
}

/* ── Layers (skill_groups) ──────────────────────────────── */

export type LayerInput = {
  slug: string;
  name_en: string;
  name_ar: string;
  sort_order: number;
  /** Legacy marquee settings: unused by the landing, but check-constrained. */
  direction: SkillGroup["direction"];
  speed_s: number;
};

export async function insertLayer(input: LayerInput): Promise<SkillGroup> {
  const res = await supabase.from("skill_groups").insert(input).select(LAYER_COLUMNS);
  return check<SkillGroup>(res as never)[0];
}

export async function patchLayer(id: number, input: Partial<LayerInput>): Promise<void> {
  check(await supabase.from("skill_groups").update(input).eq("id", id).select("id"));
}

/** Layer positions; pass only the rows whose sort_order changes. */
export async function orderLayers(order: { id: number; sort_order: number }[]): Promise<void> {
  const results = await Promise.all(
    order.map(({ id, sort_order }) => supabase.from("skill_groups").update({ sort_order }).eq("id", id).select("id")),
  );
  results.forEach((r) => check(r));
}

export async function removeLayer(id: number): Promise<void> {
  check(await supabase.from("skill_groups").delete().eq("id", id).select("id"));
}

/* ── Categories ─────────────────────────────────────────── */

export type CategoryInput = { slug: string; name_en: string; name_ar: string };

export async function insertCategory(input: CategoryInput): Promise<ProjectCategory> {
  const res = await supabase.from("project_categories").insert(input).select(CATEGORY_COLUMNS);
  return check<ProjectCategory>(res as never)[0];
}

export async function patchCategory(id: number, input: CategoryInput): Promise<void> {
  check(await supabase.from("project_categories").update(input).eq("id", id).select("id"));
}

export async function removeCategory(id: number): Promise<void> {
  check(await supabase.from("project_categories").delete().eq("id", id).select("id"));
}

/* ── Cache ──────────────────────────────────────────────── */

/** After any skill or layer write: the admin lists and every public view
 *  that embeds skills (the stack, project chips, project pages). */
export function invalidateSkills(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: cmsKeys.skills }),
    qc.invalidateQueries({ queryKey: cmsKeys.skillGroups }),
    qc.invalidateQueries({ queryKey: cmsKeys.projects }),
    qc.invalidateQueries({ queryKey: ["skills"] }),
    qc.invalidateQueries({ queryKey: ["projects"] }),
    qc.invalidateQueries({ queryKey: ["project"] }),
  ]);
}

export function invalidateCategories(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: cmsKeys.categories }),
    qc.invalidateQueries({ queryKey: cmsKeys.projects }),
    qc.invalidateQueries({ queryKey: ["projects"] }),
    qc.invalidateQueries({ queryKey: ["project"] }),
  ]);
}
