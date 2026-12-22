import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import {
  fetchAdminExperiences,
  fetchAdminProjects,
  type Experience,
  type ExperiencePayload,
} from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";
import { cmsSchema, z } from "@/manage/form";

/*
 * Everything the experience screens share: the form shape, its schema, the
 * row <-> form conversions, the queries and the cache keys a write touches.
 *
 * The `experiences` table (checked against the live schema):
 *   id, slug (unique), company_name, company_logo_url,
 *   role_en / role_ar (not null), description_en / _ar, location_en / _ar,
 *   start_date (date, not null), end_date (date), is_current, created_at.
 * There is no sort column: the site orders roles by start_date, newest first.
 */

export const SCOPE = "experiences";

/** `YYYY-MM`. Partially chosen months are kept as `YYYY-` or `-MM`. */
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export type ExperienceValues = {
  company_name: string;
  role_en: string;
  role_ar: string;
  slug: string;
  start: string;
  end: string;
  is_current: boolean;
  description_en: string;
  description_ar: string;
  location_en: string;
  location_ar: string;
  company_logo_url: string | null;
};

export const emptyValues: ExperienceValues = {
  company_name: "",
  role_en: "",
  role_ar: "",
  slug: "",
  start: "",
  end: "",
  is_current: false,
  description_en: "",
  description_ar: "",
  location_en: "",
  location_ar: "",
  company_logo_url: null,
};

const E = "experiences.editor.errors";

/** `takenSlugs`: slugs used by other roles (the column is unique). */
export function experienceSchema(takenSlugs: ReadonlySet<string>) {
  return z
    .object({
      company_name: cmsSchema.requiredText(120),
      role_en: cmsSchema.optionalText(120),
      role_ar: cmsSchema.optionalText(120),
      slug: cmsSchema.slug().refine((s) => !takenSlugs.has(s), `${E}.slugTaken`),
      start: z.string(),
      end: z.string(),
      is_current: z.boolean(),
      description_en: cmsSchema.optionalText(1500),
      description_ar: cmsSchema.optionalText(1500),
      location_en: cmsSchema.optionalText(120),
      location_ar: cmsSchema.optionalText(120),
      company_logo_url: z
        .string()
        .trim()
        .nullable()
        .refine((v) => !v || /^https?:\/\/\S+$/.test(v), "common.validation.url"),
    })
    .superRefine((v, ctx) => {
      if (!v.role_en && !v.role_ar) {
        ctx.addIssue({ code: "custom", path: ["role_en"], message: `${E}.roleRequired` });
      }
      const month = (field: "start" | "end", required: string) => {
        const value = v[field];
        if (!value) {
          ctx.addIssue({ code: "custom", path: [field], message: required });
          return false;
        }
        if (!MONTH.test(value)) {
          ctx.addIssue({ code: "custom", path: [field], message: `${E}.monthIncomplete` });
          return false;
        }
        return true;
      };
      const startOk = month("start", `${E}.startRequired`);
      if (v.is_current) return;
      const endOk = month("end", `${E}.endRequired`);
      if (startOk && endOk && v.end < v.start) {
        ctx.addIssue({ code: "custom", path: ["end"], message: `${E}.endBeforeStart` });
      }
    });
}

export const isCompleteMonth = (v: string) => MONTH.test(v);

/* ── Conversions ─────────────────────────────────────────── */

/** `date` column → `YYYY-MM` (rows are stored on the 1st of the month). */
const toMonth = (iso: string | null | undefined) => (iso ? iso.slice(0, 7) : "");
const toIsoDate = (month: string) => `${month}-01`;

export function toValues(exp: Experience): ExperienceValues {
  return {
    company_name: exp.company_name ?? "",
    role_en: exp.role_en ?? "",
    role_ar: exp.role_ar ?? "",
    slug: exp.slug ?? "",
    start: toMonth(exp.start_date),
    end: toMonth(exp.end_date),
    is_current: Boolean(exp.is_current),
    description_en: exp.description_en ?? "",
    description_ar: exp.description_ar ?? "",
    location_en: exp.location_en ?? "",
    location_ar: exp.location_ar ?? "",
    company_logo_url: exp.company_logo_url || null,
  };
}

/**
 * Form → row. Same rule as the legacy manager: a language left empty takes
 * the other language's text, because the public pages read one column per
 * locale and an empty one would render a blank role.
 */
export function toPayload(v: ExperienceValues): ExperiencePayload {
  const both = (en: string, ar: string) => {
    const e = en.trim();
    const a = ar.trim();
    return { en: e || a, ar: a || e };
  };
  const role = both(v.role_en, v.role_ar);
  const desc = both(v.description_en, v.description_ar);
  const loc = both(v.location_en, v.location_ar);
  return {
    slug: v.slug.trim(),
    company_name: v.company_name.trim(),
    company_logo_url: v.company_logo_url?.trim() || null,
    role_en: role.en,
    role_ar: role.ar,
    description_en: desc.en || null,
    description_ar: desc.ar || null,
    location_en: loc.en || null,
    location_ar: loc.ar || null,
    start_date: toIsoDate(v.start),
    end_date: v.is_current ? null : toIsoDate(v.end),
    is_current: v.is_current,
  };
}

/** The saved row as the form will show it after a save (fallbacks applied). */
export function payloadToValues(p: ExperiencePayload): ExperienceValues {
  return toValues({ id: "", role: "", description: null, location: null, ...p } as Experience);
}

/* ── Queries ─────────────────────────────────────────────── */

/** Same key as the palette and overview: one cache entry for every screen. */
export function useAdminExperiences() {
  return useQuery({ queryKey: cmsKeys.experiences, queryFn: fetchAdminExperiences });
}

/** Projects, for "built here" counts. Shares the projects screen's cache. */
export function useAdminProjects() {
  return useQuery({ queryKey: cmsKeys.projects, queryFn: fetchAdminProjects, staleTime: 60_000 });
}

/** Count of projects per experience id. */
export function useLinkedProjectCounts() {
  const { data } = useAdminProjects();
  const counts = new Map<string, number>();
  for (const p of data ?? []) {
    if (p.experience_id) counts.set(p.experience_id, (counts.get(p.experience_id) ?? 0) + 1);
  }
  return { counts, projects: data ?? [] };
}

/**
 * Every cache entry that shows experience data: the CMS list, the public
 * timeline and role pages, and projects (they embed their role's company).
 */
export function invalidateExperienceQueries(qc: QueryClient) {
  return Promise.all(
    [
      cmsKeys.experiences,
      cmsKeys.projects,
      ["experiences"],
      ["experience"],
      ["experience-projects"],
      ["projects"],
      ["project"],
    ].map((queryKey) => qc.invalidateQueries({ queryKey })),
  );
}

/* ── Display helpers ─────────────────────────────────────── */

/** Newest first by start date, then current roles first, then by name. */
export function compareByStart(a: Experience, b: Experience) {
  return (
    (b.start_date ?? "").localeCompare(a.start_date ?? "") ||
    Number(Boolean(b.is_current)) - Number(Boolean(a.is_current)) ||
    (a.company_name ?? "").localeCompare(b.company_name ?? "")
  );
}

export function roleOf(exp: Pick<Experience, "role_en" | "role_ar" | "role">, lang: "en" | "ar") {
  return (lang === "ar" ? exp.role_ar || exp.role_en : exp.role_en || exp.role_ar) || exp.role || "";
}

export function displayName(t: TFunction, exp: Experience, lang: "en" | "ar") {
  const role = roleOf(exp, lang);
  if (!role) return exp.company_name || t("experiences.untitled");
  return t("experiences.name", { role, company: exp.company_name });
}

/** Whether a language has every text the other language has. */
export function languageComplete(exp: Experience, lang: "en" | "ar") {
  const other = lang === "en" ? "ar" : "en";
  const get = (f: "role" | "description" | "location", l: "en" | "ar") =>
    String((exp as Record<string, unknown>)[`${f}_${l}`] ?? "").trim();
  return (["role", "description", "location"] as const).every(
    (f) => get(f, lang) !== "" || (f !== "role" && get(f, other) === ""),
  );
}

/** Months covered, counting both the first and the last month. */
export function monthsBetween(start: string, end: string | null) {
  if (!isCompleteMonth(start.slice(0, 7))) return null;
  const now = new Date();
  const to = end && isCompleteMonth(end.slice(0, 7)) ? end.slice(0, 7) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [sy, sm] = start.slice(0, 7).split("-").map(Number);
  const [ey, em] = to.split("-").map(Number);
  const months = (ey - sy) * 12 + (em - sm) + 1;
  return months > 0 ? months : null;
}

export function formatDuration(t: TFunction, months: number | null) {
  if (!months) return "";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const years = y ? t("experiences.duration.years", { count: y }) : "";
  const mos = m ? t("experiences.duration.months", { count: m }) : "";
  return years && mos ? t("experiences.duration.join", { years, months: mos }) : years || mos;
}

/** "Jun 2025" in the given language, always on the Gregorian calendar. */
export function formatMonth(month: string, lang: string) {
  if (!isCompleteMonth(month.slice(0, 7))) return "";
  const [y, m] = month.slice(0, 7).split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(lang === "ar" ? "ar" : "en-US", {
    year: "numeric",
    month: "short",
    calendar: "gregory",
  });
}
