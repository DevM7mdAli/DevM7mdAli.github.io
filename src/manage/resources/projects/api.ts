import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  createCategory,
  createProject,
  deleteProject,
  fetchAdminExperiences,
  fetchAdminProjects,
  fetchAdminSkillGroups,
  fetchAdminSkills,
  fetchCategoriesOrThrow,
  reorderProjects,
  setProjectFeatured,
  updateProject,
  type CreateProjectPayload,
  type Project,
} from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";

/*
 * Data access for the projects screens. Reads share the CMS cache keys (the
 * palette and the overview read the same entries); every write invalidates
 * both the CMS keys and the public landing keys so the site updates without
 * a reload.
 */

/** Public keys that render projects: the archive + walk + Skills section
 *  (["projects", locale]), the detail page and the experience pages. */
const PUBLIC_PROJECT_KEYS = [["projects"], ["project"], ["experience-projects"]] as const;

export function invalidateProjects(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: cmsKeys.projects }),
    ...PUBLIC_PROJECT_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })),
  ]);
}

export function useProjectsQuery() {
  return useQuery({ queryKey: cmsKeys.projects, queryFn: fetchAdminProjects, staleTime: 30_000 });
}

export function useCategoriesQuery() {
  return useQuery({ queryKey: cmsKeys.categories, queryFn: fetchCategoriesOrThrow, staleTime: 60_000 });
}

export function useSkillsQuery() {
  return useQuery({ queryKey: cmsKeys.skills, queryFn: fetchAdminSkills, staleTime: 60_000 });
}

export function useSkillGroupsQuery() {
  return useQuery({ queryKey: cmsKeys.skillGroups, queryFn: fetchAdminSkillGroups, staleTime: 60_000 });
}

export function useExperiencesQuery() {
  return useQuery({ queryKey: cmsKeys.experiences, queryFn: fetchAdminExperiences, staleTime: 60_000 });
}

/** Optimistic featured toggle for one or many projects; rolls back on failure. */
export function useSetFeatured() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, next }: { ids: string[]; next: boolean }) =>
      Promise.all(ids.map((id) => setProjectFeatured(id, next))),
    onMutate: async ({ ids, next }) => {
      await qc.cancelQueries({ queryKey: cmsKeys.projects });
      const previous = qc.getQueryData<Project[]>(cmsKeys.projects);
      const set = new Set(ids);
      qc.setQueryData<Project[]>(cmsKeys.projects, (old) =>
        old?.map((p) => (set.has(p.id) ? { ...p, is_featured: next } : p)),
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(cmsKeys.projects, ctx.previous);
    },
    onSettled: () => invalidateProjects(qc),
  });
}

export function useReorderProjects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => reorderProjects(ids),
    onSuccess: (_data, ids) => {
      // Write the new order into the cache straight away so leaving reorder
      // mode doesn't flash the old order while the refetch is in flight.
      const index = new Map(ids.map((id, i) => [id, i]));
      qc.setQueryData<Project[]>(cmsKeys.projects, (old) =>
        old
          ?.map((p) => ({ ...p, sort_order: index.get(p.id) ?? p.sort_order }))
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
      );
      return invalidateProjects(qc);
    },
  });
}

export function useSaveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: CreateProjectPayload }) => {
      if (id) {
        await updateProject(id, payload);
        return { id };
      }
      const row = (await createProject(payload)) as { id: string };
      return { id: row.id };
    },
    // Awaited, so the editor can navigate to the new record once the list
    // (its data source) already contains it.
    onSuccess: () => invalidateProjects(qc),
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ en, ar }: { en: string; ar: string }) => createCategory(en, ar) as Promise<{ id: number; name_en: string }>,
    onSuccess: () => qc.invalidateQueries({ queryKey: cmsKeys.categories }),
  });
}

/** Commit for toastDelete: deletes every id, then refreshes the lists. */
export function deleteProjects(ids: string[]) {
  return Promise.all(ids.map((id) => deleteProject(id)));
}
