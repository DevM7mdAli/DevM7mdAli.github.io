/**
 * TanStack Query keys shared across the CMS. They match the keys the legacy
 * managers already use, so the command palette, the overview and the new
 * resource screens all read (and invalidate) the same cache entries.
 *
 * After a write, also invalidate the public keys (`["projects"]`,
 * `["experiences"]`, `["skills"]` …) so the landing page shows
 * the change without a reload.
 */
export const cmsKeys = {
  projects: ["admin-projects"] as const,
  experiences: ["admin-experiences"] as const,
  categories: ["categories"] as const,
  skills: ["admin-skills"] as const,
  skillGroups: ["admin-skill-groups"] as const,
  // Separate from the public ["profileSettings"] entry on purpose: the public
  // fetcher turns a failed read into null, and the editor must never load that
  // as an empty profile. Profile saves invalidate both keys.
  profile: ["admin-profile"] as const,
};
