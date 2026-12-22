import type { Experience, ProfileSettings, Project, ProjectCategory, Skill, SkillGroup } from "@/lib/supabase";
import { CURRENT_DOMAIN, OLD_DOMAIN, PROFILE_DEFAULTS, pointsAtOldDomain, resumeBuilderHost } from "@/manage/resources/profile/model";

/*
 * Content-health checks for the overview. Each check is a plain definition:
 * add one to CHECKS and the dashboard renders it (title, why, affected items,
 * Fix link) with no other change. Strings live under overview.checks.<key>:
 *   title (plural on {{count}} = number of items), why, pass.
 * Pure: no React, no fetching.
 */

export type Severity = "critical" | "warning" | "notice";

export type HealthData = {
  projects: Project[];
  experiences: Experience[];
  skills: Skill[];
  groups: SkillGroup[];
  categories: ProjectCategory[];
  profile: ProfileSettings | null;
};

/** One thing a check flagged, linking straight to its editor. */
export type AffectedItem = {
  id: string;
  label: string;
  /** i18n keys under overview.fields.* naming what's wrong with it. */
  fields?: string[];
  to: string;
};

export type CheckOutcome = {
  ok: boolean;
  items: AffectedItem[];
  /** Interpolation for the title/pass strings (count defaults to items.length). */
  values?: Record<string, string | number>;
};

export type CheckContext = { lang: "en" | "ar" };

export type HealthCheck = {
  id: string;
  /** Key under overview.checks. */
  key: string;
  severity: Severity;
  run: (data: HealthData, ctx: CheckContext) => CheckOutcome;
  /** Where "Fix" goes; defaults to the first affected item's editor. */
  fix?: (outcome: CheckOutcome) => string;
};

export const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, notice: 2 };

/* ── Helpers ─────────────────────────────────────────── */

const blank = (v: string | null | undefined) => !v || !v.trim();

const projectTo = (p: Project) => `/manage/projects/${p.id}`;
const experienceTo = (e: Experience) => `/manage/experience/${e.id}`;

function projectLabel(p: Project, lang: "en" | "ar") {
  return (lang === "ar" ? p.title_ar || p.title_en : p.title_en || p.title_ar) || p.slug;
}
function experienceLabel(e: Experience) {
  return e.company_name || e.slug;
}
function categoryLabel(c: ProjectCategory, lang: "en" | "ar") {
  return (lang === "ar" ? c.name_ar || c.name_en : c.name_en || c.name_ar) || c.slug;
}

const outcome = (items: AffectedItem[], values?: CheckOutcome["values"]): CheckOutcome => ({ ok: items.length === 0, items, values });

/** Projects missing their title / description in `lang`. */
function projectsMissing(lang: "en" | "ar") {
  return (d: HealthData, ctx: CheckContext) =>
    outcome(
      d.projects.flatMap((p) => {
        const fields = [
          blank(lang === "ar" ? p.title_ar : p.title_en) && "title",
          blank(lang === "ar" ? p.description_ar : p.description_en) && "description",
        ].filter(Boolean) as string[];
        return fields.length ? [{ id: p.id, label: projectLabel(p, ctx.lang), fields, to: projectTo(p) }] : [];
      }),
    );
}

/**
 * Experiences missing role / description in `lang`. Location is optional,
 * so it is only flagged when the other language has one.
 */
function experiencesMissing(lang: "en" | "ar") {
  const other = lang === "ar" ? "en" : "ar";
  return (d: HealthData) =>
    outcome(
      d.experiences.flatMap((e) => {
        const get = (f: "role" | "description" | "location", l: "en" | "ar") => e[`${f}_${l}` as const] as string | null | undefined;
        const fields = [
          blank(get("role", lang)) && "role",
          blank(get("description", lang)) && "description",
          blank(get("location", lang)) && !blank(get("location", other)) && "location",
        ].filter(Boolean) as string[];
        return fields.length ? [{ id: e.id, label: experienceLabel(e), fields, to: experienceTo(e) }] : [];
      }),
    );
}

function categoriesMissing(lang: "en" | "ar") {
  return (d: HealthData, ctx: CheckContext) =>
    outcome(
      d.categories
        .filter((c) => blank(lang === "ar" ? c.name_ar : c.name_en))
        .map((c) => ({ id: String(c.id), label: categoryLabel(c, ctx.lang), fields: ["name"], to: "/manage/categories" })),
    );
}

/** Visible skills: hidden ones never reach the landing, so they aren't judged. */
const visibleSkills = (d: HealthData) => d.skills.filter((s) => s.is_visible !== false);

const PROFILE_LINKS: { key: keyof ProfileSettings; field: string }[] = [
  { key: "email", field: "email" },
  { key: "linkedin_url", field: "linkedin" },
  { key: "github_url", field: "github" },
  { key: "x_url", field: "x" },
];

/* ── Definitions (display order within a severity) ────── */

export const CHECKS: HealthCheck[] = [
  {
    id: "featured",
    key: "featured",
    severity: "critical",
    run: (d) => {
      const count = d.projects.filter((p) => p.is_featured).length;
      return { ok: count > 0, items: [], values: { count } };
    },
    fix: () => "/manage/projects",
  },
  { id: "projects-ar", key: "projectsAr", severity: "warning", run: projectsMissing("ar") },
  { id: "projects-en", key: "projectsEn", severity: "warning", run: projectsMissing("en") },
  { id: "experiences-ar", key: "experiencesAr", severity: "warning", run: experiencesMissing("ar") },
  { id: "experiences-en", key: "experiencesEn", severity: "warning", run: experiencesMissing("en") },
  { id: "categories-ar", key: "categoriesAr", severity: "warning", run: categoriesMissing("ar"), fix: () => "/manage/categories" },
  { id: "categories-en", key: "categoriesEn", severity: "warning", run: categoriesMissing("en"), fix: () => "/manage/categories" },
  {
    id: "covers",
    key: "covers",
    severity: "warning",
    run: (d, ctx) =>
      outcome(d.projects.filter((p) => blank(p.image_url)).map((p) => ({ id: p.id, label: projectLabel(p, ctx.lang), to: projectTo(p) }))),
  },
  {
    id: "old-domain",
    key: "oldDomain",
    severity: "warning",
    run: (d, ctx) => {
      const items: AffectedItem[] = [];
      for (const p of d.projects) {
        const fields = [
          pointsAtOldDomain(p.live_url) && "liveUrl",
          pointsAtOldDomain(p.github_url) && "githubUrl",
          pointsAtOldDomain(p.image_url) && "imageUrl",
          pointsAtOldDomain(p.showcase_image_url) && "showcaseImage",
        ].filter(Boolean) as string[];
        fields.forEach((f) => items.push({ id: `${p.id}:${f}`, label: projectLabel(p, ctx.lang), fields: [f], to: projectTo(p) }));
      }
      for (const e of d.experiences) {
        if (pointsAtOldDomain(e.company_logo_url)) items.push({ id: `${e.id}:logo`, label: experienceLabel(e), fields: ["logo"], to: experienceTo(e) });
      }
      const pr = d.profile;
      const profileFields = [
        pointsAtOldDomain(pr?.resume_url) && "resume",
        pointsAtOldDomain(pr?.linkedin_url) && "linkedin",
        pointsAtOldDomain(pr?.github_url) && "github",
        pointsAtOldDomain(pr?.x_url) && "x",
        pointsAtOldDomain(pr?.email) && "email",
      ].filter(Boolean) as string[];
      profileFields.forEach((f) => items.push({ id: `profile:${f}`, label: "", fields: [f], to: "/manage/profile#contact" }));
      return outcome(items, { old: OLD_DOMAIN, current: CURRENT_DOMAIN });
    },
  },
  {
    id: "skills-no-layer",
    key: "skillsNoLayer",
    severity: "warning",
    run: (d) => {
      const groupIds = new Set(d.groups.map((g) => g.id));
      return outcome(
        visibleSkills(d)
          .filter((s) => s.group_id == null || !groupIds.has(s.group_id))
          .map((s) => ({ id: s.id, label: s.name, to: "/manage/skills" })),
      );
    },
    fix: () => "/manage/skills",
  },
  {
    id: "skills-unshipped",
    key: "skillsUnshipped",
    severity: "notice",
    run: (d) => {
      const used = new Set(d.projects.flatMap((p) => (p.skills ?? []).map((s) => s.id)));
      return outcome(visibleSkills(d).filter((s) => !used.has(s.id)).map((s) => ({ id: s.id, label: s.name, to: "/manage/skills" })));
    },
    fix: () => "/manage/skills",
  },
  {
    id: "resume-builder",
    key: "resumeBuilder",
    severity: "notice",
    run: (d) => {
      // What the site actually links to: the saved URL, else the bundled one.
      const host = resumeBuilderHost(d.profile?.resume_url || PROFILE_DEFAULTS.resume_url);
      return { ok: !host, items: [], values: { host: host ?? "" } };
    },
    fix: () => "/manage/profile#resume",
  },
  {
    id: "profile-links",
    key: "profileLinks",
    severity: "notice",
    run: (d) =>
      outcome(
        PROFILE_LINKS.filter(({ key }) => blank(d.profile?.[key] as string | null | undefined)).map(({ field }) => ({
          id: `profile:${field}`,
          label: "",
          fields: [field],
          to: "/manage/profile#contact",
        })),
      ),
    fix: () => "/manage/profile#contact",
  },
];

export type CheckResult = HealthCheck & CheckOutcome & { fixTo: string; order: number };

/** Run every check; failing ones first (by severity, then definition order). */
export function runChecks(data: HealthData, ctx: CheckContext, checks: HealthCheck[] = CHECKS) {
  const results: CheckResult[] = checks.map((c, order) => {
    const out = c.run(data, ctx);
    return { ...c, ...out, order, fixTo: c.fix?.(out) ?? out.items[0]?.to ?? "/manage" };
  });
  const failing = results
    .filter((r) => !r.ok)
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.order - b.order);
  return { failing, passed: results.filter((r) => r.ok) };
}
