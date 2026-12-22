import { createClient, User } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string) || "";
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/** Bucket that new uploads go to. `project-images` is the legacy bucket —
 *  its URLs still resolve, but nothing writes there any more. */
export const ASSET_BUCKET = "portfolio-assets";

/* ── Shared types ──────────────────────────────────────── */

export type Locale = "en" | "ar";

/** Categories and tags use `bigint` identity keys, not UUIDs. */
export type ProjectCategory = {
  id: number;
  slug: string;
  name: string;
  name_en?: string;
  name_ar?: string;
  created_at?: string;
};

/** The experience a project was built during, as embedded on a project. */
export type AssociatedWork = {
  id: string;
  slug: string;
  company_name: string;
  role: string;
  is_current: boolean;
};

export type Project = {
  id: string;
  slug: string;
  image_url: string | null;
  github_url: string | null;
  live_url: string | null;
  title: string;
  title_en?: string;
  title_ar?: string;
  description: string;
  description_en?: string;
  description_ar?: string;
  category_id?: number | null;
  /** Manual display position, lowest first. Set by dragging in /manage. */
  sort_order?: number;
  /** Flagged "mainstream" projects rendered in the sticky-scroll showcase. */
  is_featured?: boolean;
  /** Optional dedicated showcase image; falls back to `image_url`. */
  showcase_image_url?: string | null;
  /** Optional hex accent colour for the sticky showcase card. */
  showcase_color?: string | null;
  /** Nullable FK — personal projects leave this null. */
  experience_id?: string | null;
  category: ProjectCategory | null;
  /** Technologies used. Replaced the old free-text tags in migration 0006 —
   *  a tag was always a technology, and skills already carry icon + colour. */
  skills: Skill[];
  associated_work: AssociatedWork | null;
  created_at?: string;
};

export type Experience = {
  id: string;
  slug: string;
  company_name: string;
  company_logo_url: string | null;
  role: string;
  role_en?: string;
  role_ar?: string;
  description: string | null;
  description_en?: string | null;
  description_ar?: string | null;
  location: string | null;
  location_en?: string | null;
  location_ar?: string | null;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  created_at?: string;
};

export type ProfileSettings = {
  id?: string;
  resume_url: string;
  linkedin_url: string;
  github_url: string;
  x_url: string;
  email: string;
  about_en?: string | null;
  about_ar?: string | null;
};

export type SkillGroup = {
  id: number;
  slug: string;
  name: string;
  name_en?: string;
  name_ar?: string;
  sort_order: number;
  direction: "left" | "right";
  speed_s: number;
};

export type Skill = {
  id: string;
  name: string;
  group_id: number | null;
  /** Key into `iconRegistry` — the bundled fast path. */
  icon_key: string | null;
  /** Uploaded SVG in `portfolio-assets` — the no-deploy fallback. */
  icon_url: string | null;
  color: string;
  sort_order: number;
  is_visible: boolean;
};

/** A carousel row: one group plus the skills in it. */
export type SkillRow = { group: SkillGroup; skills: Skill[] };

/* ── Selects ────────────────────────────────────────────── */

const projectSelect = (locale: Locale, includeShowcase = true) => `
  id,
  slug,
  image_url,
  github_url,
  live_url,
  category_id,
  experience_id,
  sort_order,
  ${includeShowcase ? "is_featured, showcase_image_url, showcase_color," : ""}
  title:title_${locale},
  description:description_${locale},
  category:project_categories (
    id,
    slug,
    name:name_${locale}
  ),
  skills:project_skills (
    skill:skills (
      id, name, icon_key, icon_url, color, sort_order, group_id, is_visible
    )
  ),
  associated_work:experiences (
    id,
    slug,
    company_name,
    role:role_${locale},
    is_current
  )
`;

/**
 * Tracks whether migration 0007 (`is_featured`, `showcase_image_url`,
 * `showcase_color`) has been applied on Supabase. If a query hits a
 * missing-column error, we flip this to false and retry cleanly so the public
 * site never breaks before the SQL migration is run.
 */
let showcaseSchemaAvailable = true;

function isMissingShowcaseColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes("is_featured") ||
    msg.includes("showcase_image_url") ||
    msg.includes("showcase_color")
  );
}

/**
 * Before migration 0007 is applied, pick the top 4 projects that have cover
 * images so the sticky-scroll showcase is visible immediately out of the box.
 * Once the DB column exists, the stored `is_featured` flag is authoritative.
 */
function applyFallbackFeatured(projects: Project[]): Project[] {
  let picked = 0;
  return projects.map((p) => {
    if (p.image_url && picked < 4) {
      picked += 1;
      return { ...p, is_featured: true };
    }
    return { ...p, is_featured: false };
  });
}

const experienceSelect = (locale: Locale) => `
  id,
  slug,
  company_name,
  company_logo_url,
  start_date,
  end_date,
  is_current,
  role:role_${locale},
  description:description_${locale},
  location:location_${locale}
`;


/** PostgREST returns the join rows wrapped; flatten and order them. */
function flattenSkills(rows: any): Skill[] {
  return (rows ?? [])
    .map((r: any) => r.skill)
    .filter(Boolean)
    .sort((a: Skill, b: Skill) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/* ── Public queries ─────────────────────────────────────── */

export async function fetchProjects(locale: Locale): Promise<Project[]> {
  let { data, error } = await supabase
    .from("projects")
    .select(projectSelect(locale, showcaseSchemaAvailable))
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error && showcaseSchemaAvailable && isMissingShowcaseColumnError(error)) {
    showcaseSchemaAvailable = false;
    ({ data, error } = await supabase
      .from("projects")
      .select(projectSelect(locale, false))
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }));
  }

  if (error) {
    console.error("fetchProjects error:", error);
    return [];
  }
  const rows = (data ?? []).map((p: any) => ({
    ...p,
    is_featured: Boolean(p.is_featured),
    showcase_image_url: p.showcase_image_url ?? null,
    showcase_color: p.showcase_color ?? null,
    skills: flattenSkills(p.skills),
  })) as Project[];
  return showcaseSchemaAvailable ? rows : applyFallbackFeatured(rows);
}

/** Detail-page fetch. Returns null for an unknown slug so the route can 404. */
export async function fetchProjectBySlug(
  slug: string,
  locale: Locale,
): Promise<Project | null> {
  let { data, error } = await supabase
    .from("projects")
    .select(projectSelect(locale, showcaseSchemaAvailable))
    .eq("slug", slug)
    .maybeSingle();

  if (error && showcaseSchemaAvailable && isMissingShowcaseColumnError(error)) {
    showcaseSchemaAvailable = false;
    ({ data, error } = await supabase
      .from("projects")
      .select(projectSelect(locale, false))
      .eq("slug", slug)
      .maybeSingle());
  }

  if (error) {
    console.error("fetchProjectBySlug error:", error);
    return null;
  }
  if (!data) return null;
  return {
    ...(data as any),
    is_featured: Boolean((data as any).is_featured),
    showcase_image_url: (data as any).showcase_image_url ?? null,
    showcase_color: (data as any).showcase_color ?? null,
    skills: flattenSkills((data as any).skills),
  } as Project;
}

export async function fetchExperiences(locale: Locale): Promise<Experience[]> {
  const { data, error } = await supabase
    .from("experiences")
    .select(experienceSelect(locale))
    .order("start_date", { ascending: false });

  if (error) {
    console.error("fetchExperiences error:", error);
    return [];
  }
  return (data ?? []) as unknown as Experience[];
}

export async function fetchExperienceBySlug(
  slug: string,
  locale: Locale,
): Promise<Experience | null> {
  const { data, error } = await supabase
    .from("experiences")
    .select(experienceSelect(locale))
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    console.error("fetchExperienceBySlug error:", error);
    return null;
  }
  return (data as unknown as Experience) ?? null;
}

/** The projects built during one experience — the payoff of the FK. */
export async function fetchProjectsByExperience(
  experienceId: string,
  locale: Locale,
): Promise<Project[]> {
  let { data, error } = await supabase
    .from("projects")
    .select(projectSelect(locale, showcaseSchemaAvailable))
    .eq("experience_id", experienceId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error && showcaseSchemaAvailable && isMissingShowcaseColumnError(error)) {
    showcaseSchemaAvailable = false;
    ({ data, error } = await supabase
      .from("projects")
      .select(projectSelect(locale, false))
      .eq("experience_id", experienceId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }));
  }

  if (error) {
    console.error("fetchProjectsByExperience error:", error);
    return [];
  }
  return (data ?? []).map((p: any) => ({
    ...p,
    is_featured: Boolean(p.is_featured),
    showcase_image_url: p.showcase_image_url ?? null,
    showcase_color: p.showcase_color ?? null,
    skills: flattenSkills(p.skills),
  })) as Project[];
}

export async function fetchProfileSettings(): Promise<ProfileSettings | null> {
  const { data, error } = await supabase
    .from("profile_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("fetchProfileSettings error:", error);
    return null;
  }
  return data as ProfileSettings | null;
}

/**
 * CMS variant: throws instead of resolving null. An editor must never mistake
 * a failed read for an empty profile, or saving would overwrite the real row
 * with blanks. (The public site keeps the forgiving version above, which
 * falls back to the bundled defaults.) Still resolves null when no row exists.
 */
export async function fetchProfileSettingsOrThrow(): Promise<ProfileSettings | null> {
  const { data, error } = await supabase.from("profile_settings").select("*").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data as ProfileSettings | null;
}

/* ── Public queries: skills ─────────────────────────────── */

/**
 * Carousel rows, ordered. Returns [] on any failure so the caller can fall
 * back to the bundled static list rather than rendering an empty section.
 */
export async function fetchSkillRows(locale: Locale): Promise<SkillRow[]> {
  const [groupsRes, skillsRes] = await Promise.all([
    supabase
      .from("skill_groups")
      .select(`id, slug, sort_order, direction, speed_s, name:name_${locale}`)
      .order("sort_order", { ascending: true }),
    supabase
      .from("skills")
      .select("id, name, group_id, icon_key, icon_url, color, sort_order, is_visible")
      .eq("is_visible", true)
      .order("sort_order", { ascending: true }),
  ]);

  if (groupsRes.error || skillsRes.error) {
    console.error("fetchSkillRows error:", groupsRes.error ?? skillsRes.error);
    return [];
  }

  const groups = (groupsRes.data ?? []) as unknown as SkillGroup[];
  const skills = (skillsRes.data ?? []) as unknown as Skill[];

  return groups
    .map((group) => ({
      group,
      skills: skills.filter((s) => s.group_id === group.id),
    }))
    .filter((row) => row.skills.length > 0);
}

/* ── Admin auth ─────────────────────────────────────────── */

export async function signInAdmin(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOutAdmin() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentAdminUser(): Promise<User | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user ?? null;
}

/* ── Admin CRUD: projects ───────────────────────────────── */

export async function fetchAdminProjects(): Promise<Project[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(
      `
      *,
      category:project_categories ( * ),
      skills:project_skills ( skill:skills ( * ) ),
      associated_work:experiences ( id, slug, company_name, role_en, role_ar, is_current )
    `,
    )
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("fetchAdminProjects error:", error);
    throw new Error(error.message);
  }

  return (data ?? []).map((p: any) => ({
    ...p,
    title: p.title_en || p.title_ar || "",
    description: p.description_en || p.description_ar || "",
    category: p.category
      ? { ...p.category, name: p.category.name_en || p.category.name_ar || p.category.slug || "" }
      : null,
    skills: flattenSkills(p.skills),
    associated_work: p.associated_work
      ? {
          ...p.associated_work,
          role: p.associated_work.role_en || p.associated_work.role_ar || "",
        }
      : null,
  })) as Project[];
}

export type CreateProjectPayload = {
  slug: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  image_url?: string | null;
  github_url?: string | null;
  live_url?: string | null;
  category_id?: number | null;
  /** null = a personal project, not tied to any job. */
  experience_id?: string | null;
  is_featured?: boolean;
  showcase_image_url?: string | null;
  showcase_color?: string | null;
  skill_ids?: string[];
};

/**
 * An UPDATE or DELETE that RLS filters out (expired session, signed-out tab)
 * comes back from PostgREST as a success with zero rows. Writes ask for the
 * affected ids back and treat "none" as a failure, so the CMS never reports
 * "Saved" for a change that didn't happen.
 */
const NO_ROWS_MESSAGE =
  "Nothing was saved: the row wasn't found or your session can't write to it. Sign in again and retry.";

function expectRows(data: unknown[] | null) {
  if (!data || data.length === 0) throw new Error(NO_ROWS_MESSAGE);
}

const SHOWCASE_MIGRATION_HINT =
  "Showcase columns aren't in Supabase yet. Run supabase/migrations/0007_featured_projects.sql in the Supabase SQL Editor, then try again.";

export async function createProject(payload: CreateProjectPayload) {
  const { skill_ids = [], ...projectData } = payload;

  let { data: project, error } = await supabase
    .from("projects")
    .insert([projectData])
    .select()
    .single();

  if (error && isMissingShowcaseColumnError(error)) {
    const wantsShowcase =
      Boolean(projectData.is_featured) ||
      Boolean(projectData.showcase_image_url) ||
      Boolean(projectData.showcase_color);
    if (wantsShowcase) throw new Error(SHOWCASE_MIGRATION_HINT);

    const { is_featured, showcase_image_url, showcase_color, ...baseData } = projectData;
    ({ data: project, error } = await supabase
      .from("projects")
      .insert([baseData])
      .select()
      .single());
  }

  if (error) throw new Error(error.message);

  if (skill_ids.length > 0) {
    const { error: skillErr } = await supabase
      .from("project_skills")
      .insert(skill_ids.map((skill_id) => ({ project_id: project.id, skill_id })));
    if (skillErr) throw new Error(`Project saved, but skills failed: ${skillErr.message}`);
  }

  return project;
}

export async function updateProject(id: string, payload: CreateProjectPayload) {
  const { skill_ids, ...projectData } = payload;

  let { data, error } = await supabase.from("projects").update(projectData).eq("id", id).select("id");

  if (error && isMissingShowcaseColumnError(error)) {
    const wantsShowcase =
      Boolean(projectData.is_featured) ||
      Boolean(projectData.showcase_image_url) ||
      Boolean(projectData.showcase_color);
    if (wantsShowcase) throw new Error(SHOWCASE_MIGRATION_HINT);

    const { is_featured, showcase_image_url, showcase_color, ...baseData } = projectData;
    ({ data, error } = await supabase.from("projects").update(baseData).eq("id", id).select("id"));
  }

  if (error) throw new Error(error.message);
  expectRows(data);

  if (skill_ids !== undefined) {
    const { error: delErr } = await supabase
      .from("project_skills")
      .delete()
      .eq("project_id", id);
    if (delErr) throw new Error(`Could not replace skills: ${delErr.message}`);

    if (skill_ids.length > 0) {
      const { error: skillErr } = await supabase
        .from("project_skills")
        .insert(skill_ids.map((skill_id) => ({ project_id: id, skill_id })));
      if (skillErr) throw new Error(`Project saved, but skills failed: ${skillErr.message}`);
    }
  }
}

/** Toggle a single project's sticky-showcase flag without touching other fields. */
export async function setProjectFeatured(id: string, is_featured: boolean) {
  const { data, error } = await supabase
    .from("projects")
    .update({ is_featured })
    .eq("id", id)
    .select("id");
  if (error) {
    if (isMissingShowcaseColumnError(error)) {
      throw new Error(SHOWCASE_MIGRATION_HINT);
    }
    throw new Error(error.message);
  }
  expectRows(data);
}

/**
 * Persist a whole reorder in one round trip.
 *
 * `ids` is the complete ordered list; the RPC derives each row's position from
 * its index. Doing this row-by-row from the client would be N requests that
 * can half-apply and leave two projects sharing a position.
 */
export async function reorderProjects(ids: string[]) {
  const { error } = await supabase.rpc("reorder_projects", { ids });
  if (error) throw new Error(error.message);
}

export async function deleteProject(id: string) {
  const { data, error } = await supabase.from("projects").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  expectRows(data);
}

/* ── Admin CRUD: categories ─────────────────────────────── */

const toCategory = (cat: any): ProjectCategory => ({
  ...cat,
  name: cat.name_en || cat.name_ar || cat.slug || "",
});

export async function fetchCategories(): Promise<ProjectCategory[]> {
  const { data, error } = await supabase.from("project_categories").select("*");
  if (error) {
    console.error("fetchCategories error:", error);
    return [];
  }
  return (data ?? []).map(toCategory);
}

/** CMS variant: a failed read surfaces as an error, not as "0 categories". */
export async function fetchCategoriesOrThrow(): Promise<ProjectCategory[]> {
  const { data, error } = await supabase.from("project_categories").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []).map(toCategory);
}

export async function createCategory(name_en: string, name_ar: string) {
  const { data, error } = await supabase
    .from("project_categories")
    .insert([{ slug: slugify(name_en), name_en, name_ar }])
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateCategory(id: number, name_en: string, name_ar: string) {
  const { error } = await supabase
    .from("project_categories")
    .update({ slug: slugify(name_en), name_en, name_ar })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteCategory(id: number) {
  const { error } = await supabase.from("project_categories").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ── Admin CRUD: experiences ────────────────────────────── */

export async function fetchAdminExperiences(): Promise<Experience[]> {
  const { data, error } = await supabase
    .from("experiences")
    .select("*")
    .order("start_date", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((exp: any) => ({
    ...exp,
    role: exp.role_en || exp.role_ar || "",
    description: exp.description_en || exp.description_ar || "",
    location: exp.location_en || exp.location_ar || "",
  })) as Experience[];
}

export type ExperiencePayload = {
  slug: string;
  company_name: string;
  company_logo_url?: string | null;
  role_en: string;
  role_ar: string;
  description_en?: string | null;
  description_ar?: string | null;
  location_en?: string | null;
  location_ar?: string | null;
  /** ISO `YYYY-MM-DD` — these are `date` columns. */
  start_date: string;
  /** null for a current role. `is_current` carries that meaning. */
  end_date: string | null;
  is_current: boolean;
};

export async function createExperience(payload: ExperiencePayload) {
  const { data, error } = await supabase
    .from("experiences")
    .insert([payload])
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateExperience(id: string, payload: ExperiencePayload) {
  const { data, error } = await supabase.from("experiences").update(payload).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  expectRows(data);
}

export async function deleteExperience(id: string) {
  const { data, error } = await supabase.from("experiences").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  expectRows(data);
}

/* ── Admin CRUD: skills ─────────────────────────────────── */

export async function fetchAdminSkillGroups(): Promise<SkillGroup[]> {
  const { data, error } = await supabase
    .from("skill_groups")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((g: any) => ({
    ...g,
    name: g.name_en || g.name_ar || g.slug || "",
  })) as SkillGroup[];
}

export async function fetchAdminSkills(): Promise<Skill[]> {
  const { data, error } = await supabase
    .from("skills")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Skill[];
}

export type SkillPayload = {
  name: string;
  group_id: number | null;
  icon_key: string | null;
  icon_url: string | null;
  color: string;
  sort_order: number;
  is_visible: boolean;
};

export async function createSkill(payload: SkillPayload) {
  const { data, error } = await supabase.from("skills").insert([payload]).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateSkill(id: string, payload: SkillPayload) {
  const { error } = await supabase.from("skills").update(payload).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Row + order after a skill is dragged onto a carousel row. */
export type SkillPlacement = {
  id: string;
  group_id: number | null;
  sort_order: number;
};

/**
 * Writes only `group_id` and `sort_order`. Dragging between rows must not
 * clobber the rest of the skill (icon, colour, visibility) the way a full
 * `updateSkill` would if we reconstructed the payload from a stale card.
 */
export async function placeSkills(placements: SkillPlacement[]) {
  const results = await Promise.all(
    placements.map(({ id, group_id, sort_order }) =>
      supabase.from("skills").update({ group_id, sort_order }).eq("id", id),
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
}

export async function deleteSkill(id: string) {
  const { error } = await supabase.from("skills").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ── Admin CRUD: profile settings ───────────────────────── */

export async function updateProfileSettings(payload: ProfileSettings) {
  const { data: existing, error: readErr } = await supabase
    .from("profile_settings")
    .select("id")
    .limit(1);
  if (readErr) throw new Error(readErr.message);

  if (existing && existing.length > 0) {
    const { data, error } = await supabase
      .from("profile_settings")
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq("id", existing[0].id)
      .select("id");
    if (error) throw new Error(error.message);
    expectRows(data);
  } else {
    const { error } = await supabase.from("profile_settings").insert([payload]);
    if (error) throw new Error(error.message);
  }
}

/* ── Helpers ────────────────────────────────────────────── */

/** Mirrors `public.slugify()` in migration 0004 — keep the two in step. */
export function slugify(src: string): string {
  return src
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* ── Storage ────────────────────────────────────────────── */

/**
 * Turns a Supabase Storage error into something that names the actual fix.
 *
 * The three failures below are genuinely different problems and used to be
 * collapsed into one message that always blamed a missing bucket — which is
 * how "Bucket not found" ended up describing a permissions gap.
 */
function describeUploadError(err: { message?: string; name?: string } | null): string {
  const raw = err?.message ?? "Unknown error";
  const msg = raw.toLowerCase();

  if (msg.includes("bucket not found") || msg.includes("nosuchbucket")) {
    return (
      `Storage rejected the upload with "Bucket not found". The '${ASSET_BUCKET}' bucket ` +
      `usually does exist — this is normally a missing SELECT policy on storage.buckets, ` +
      `which hides the bucket from your role. Run supabase/migrations/0002_storage.sql.`
    );
  }
  if (msg.includes("row-level security") || msg.includes("violates") || msg.includes("unauthorized")) {
    return (
      `Storage denied the write. You are signed in, but there is no INSERT/UPDATE policy ` +
      `on storage.objects for '${ASSET_BUCKET}'. Run supabase/migrations/0002_storage.sql.`
    );
  }
  if (msg.includes("payload too large") || msg.includes("exceeded the maximum")) {
    return "That file is over the 5 MB limit for this bucket. Compress it and try again.";
  }
  if (msg.includes("mime") || msg.includes("content type")) {
    return "That file type isn't allowed. Use PNG, JPEG, WebP, GIF, SVG, or PDF.";
  }
  return `Upload failed: ${raw}`;
}

export async function uploadAssetFile(file: File, folder = "assets"): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;

  const { error } = await supabase.storage
    .from(ASSET_BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type || undefined });

  if (error) throw new Error(describeUploadError(error));

  const { data } = supabase.storage.from(ASSET_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
