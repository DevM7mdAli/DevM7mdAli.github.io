import { z, cmsSchema } from "@/manage/form";
import { slugify, type CreateProjectPayload, type Experience, type Project, type ProjectCategory, type Skill } from "@/lib/supabase";

export type Lang = "en" | "ar";

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 1200;
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Editor schema. Built per screen so the slug can be checked against the
 * other projects (the column is unique; catching it here beats a raw
 * Postgres error on save).
 */
export function projectSchema(takenSlugs: Set<string>) {
  return z.object({
    title_en: cmsSchema.requiredText(TITLE_MAX),
    title_ar: cmsSchema.optionalText(TITLE_MAX),
    description_en: cmsSchema.optionalText(DESCRIPTION_MAX),
    description_ar: cmsSchema.optionalText(DESCRIPTION_MAX),
    slug: cmsSchema.slug().refine((s) => !takenSlugs.has(s), "projects.editor.validation.slugTaken"),
    image_url: cmsSchema.imageUrl(),
    live_url: cmsSchema.optionalUrl(),
    github_url: cmsSchema.optionalUrl(),
    /** "" = none. Stored as a bigint id. */
    category_id: z.string(),
    /** "" = personal project. */
    experience_id: z.string(),
    skill_ids: z.array(z.string()),
    is_featured: z.boolean(),
    showcase_image_url: cmsSchema.imageUrl(),
    showcase_color: z.string().trim(),
  }).superRefine((v, ctx) => {
    // The colour input only shows while featured; never block a save on a
    // field the user can't see.
    if (v.is_featured && v.showcase_color !== "" && !HEX.test(v.showcase_color)) {
      ctx.addIssue({ code: "custom", path: ["showcase_color"], message: "projects.editor.validation.color" });
    }
  });
}

export type ProjectValues = z.infer<ReturnType<typeof projectSchema>>;

export const EMPTY_VALUES: ProjectValues = {
  title_en: "",
  title_ar: "",
  description_en: "",
  description_ar: "",
  slug: "",
  image_url: null,
  live_url: "",
  github_url: "",
  category_id: "",
  experience_id: "",
  skill_ids: [],
  is_featured: false,
  showcase_image_url: null,
  showcase_color: "",
};

/** Canonical order for a skill id list (the site's own order), so picking
 *  the same set in a different order never reads as an unsaved change. */
export function sortSkillIds(ids: string[], skills: Skill[] | undefined): string[] {
  if (!skills) return ids;
  // Same rule as flattenSkills() in lib/supabase: sort_order, then name.
  const ordered = [...skills].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const rank = new Map(ordered.map((s, i) => [s.id, i]));
  return [...new Set(ids)].sort((a, b) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9));
}

/**
 * The legacy editor saved an empty language as a copy of the other one, so
 * the public site never renders a blank. A description that is identical in
 * both languages is therefore an untranslated Arabic copy: the editor shows
 * it as empty (with the fallback placeholder), and saving copies it again,
 * so the round trip is lossless.
 */
function untranslated(en?: string | null, ar?: string | null) {
  return Boolean(en) && en === ar;
}

export function toValues(p: Project, skills: Skill[] | undefined): ProjectValues {
  const titleEn = p.title_en ?? "";
  const descEn = p.description_en ?? "";
  return {
    title_en: titleEn,
    title_ar: p.title_ar ?? "",
    description_en: descEn,
    description_ar: untranslated(descEn, p.description_ar) ? "" : (p.description_ar ?? ""),
    slug: p.slug ?? "",
    image_url: p.image_url || null,
    live_url: p.live_url ?? "",
    github_url: p.github_url ?? "",
    category_id: p.category_id != null ? String(p.category_id) : p.category ? String(p.category.id) : "",
    experience_id: p.experience_id ?? "",
    skill_ids: sortSkillIds((p.skills ?? []).map((s) => s.id), skills),
    is_featured: Boolean(p.is_featured),
    showcase_image_url: p.showcase_image_url || null,
    showcase_color: p.showcase_color ?? "",
  };
}

export function toPayload(v: ProjectValues): CreateProjectPayload {
  const titleEn = v.title_en.trim();
  const titleAr = v.title_ar.trim();
  const descEn = v.description_en.trim();
  const descAr = v.description_ar.trim();
  return {
    slug: slugify(v.slug) || slugify(titleEn),
    title_en: titleEn || titleAr,
    title_ar: titleAr || titleEn,
    description_en: descEn || descAr,
    description_ar: descAr || descEn,
    image_url: v.image_url || null,
    github_url: v.github_url.trim() || null,
    live_url: v.live_url.trim() || null,
    category_id: v.category_id ? Number(v.category_id) : null,
    experience_id: v.experience_id || null,
    is_featured: v.is_featured,
    showcase_image_url: v.showcase_image_url || null,
    showcase_color: HEX.test(v.showcase_color.trim()) ? v.showcase_color.trim().toUpperCase() : null,
    skill_ids: v.skill_ids,
  };
}

/** Title in the UI language, falling back to the other one. */
export function projectTitle(p: Pick<Project, "title_en" | "title_ar" | "slug">, lang: string) {
  return (lang === "ar" ? p.title_ar || p.title_en : p.title_en || p.title_ar) || p.slug || "";
}

export function categoryName(c: Pick<ProjectCategory, "name_en" | "name_ar" | "slug"> | null | undefined, lang: string) {
  if (!c) return "";
  return (lang === "ar" ? c.name_ar || c.name_en : c.name_en || c.name_ar) || c.slug || "";
}

export function experienceLabel(e: Experience, lang: string) {
  const role = lang === "ar" ? e.role_ar || e.role_en || e.role : e.role_en || e.role_ar || e.role;
  return role ? `${e.company_name} · ${role}` : e.company_name;
}

/** Per-language completeness for the list's dots. */
export function completeness(p: Project) {
  const en = Boolean(p.title_en?.trim() && p.description_en?.trim());
  const ar = Boolean(p.title_ar?.trim() && p.description_ar?.trim() && !untranslated(p.description_en, p.description_ar));
  return { en, ar };
}

export function formatDate(iso: string | undefined, lang: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en-GB", { day: "numeric", month: "short", year: "numeric", calendar: "gregory" }).format(d);
}

export function publicPath(slug: string) {
  return `/projects/${slug}`;
}
