import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchAdminProjects,
  fetchAdminSkillGroups,
  fetchAdminSkills,
  fetchCategoriesOrThrow,
  type Project,
  type Skill,
  type SkillGroup,
} from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";

const NO_SKILLS: Skill[] = [];
const NO_GROUPS: SkillGroup[] = [];
const NO_PROJECTS: Project[] = [];

export type ProjectRef = { id: string; title: string };

/** Skills, layers and the projects that use each skill. */
export function useSkillsData() {
  const skillsQ = useQuery({ queryKey: cmsKeys.skills, queryFn: fetchAdminSkills });
  const groupsQ = useQuery({ queryKey: cmsKeys.skillGroups, queryFn: fetchAdminSkillGroups });
  // Same key + fetcher as the projects list, overview and palette: one cache entry.
  const projectsQ = useQuery({ queryKey: cmsKeys.projects, queryFn: fetchAdminProjects });

  const skills = skillsQ.data ?? NO_SKILLS;
  const groups = useMemo(
    () => [...(groupsQ.data ?? NO_GROUPS)].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
    [groupsQ.data],
  );
  const projects = projectsQ.data ?? NO_PROJECTS;

  /** skill id → projects linking it (the landing's "shipped in N"). */
  const usage = useMemo(() => {
    const m = new Map<string, ProjectRef[]>();
    for (const p of projects) {
      for (const s of p.skills ?? []) {
        const list = m.get(s.id) ?? [];
        list.push({ id: p.id, title: p.title_en || p.title_ar || p.title || p.slug });
        m.set(s.id, list);
      }
    }
    return m;
  }, [projects]);

  return {
    skills,
    groups,
    usage,
    /** Counts are unknown until projects load; tiles show a placeholder. */
    usageReady: projectsQ.isSuccess,
    isLoading: skillsQ.isLoading || groupsQ.isLoading,
    error: skillsQ.error ?? groupsQ.error,
    refetch: () => Promise.all([skillsQ.refetch(), groupsQ.refetch()]),
  };
}

/** Categories plus how many projects use each. */
export function useCategoriesData() {
  const categoriesQ = useQuery({ queryKey: cmsKeys.categories, queryFn: fetchCategoriesOrThrow });
  const projectsQ = useQuery({ queryKey: cmsKeys.projects, queryFn: fetchAdminProjects });

  const usage = useMemo(() => {
    const m = new Map<number, ProjectRef[]>();
    for (const p of projectsQ.data ?? NO_PROJECTS) {
      if (p.category_id == null) continue;
      const list = m.get(p.category_id) ?? [];
      list.push({ id: p.id, title: p.title_en || p.title_ar || p.title || p.slug });
      m.set(p.category_id, list);
    }
    return m;
  }, [projectsQ.data]);

  return {
    categories: categoriesQ.data,
    usage,
    usageReady: projectsQ.isSuccess,
    isLoading: categoriesQ.isLoading,
  };
}
