import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { fetchProjects, type Locale, type Project } from "../../../lib/supabase";
import { useSkillRows } from "../../../hooks/useSkills";
import { buildStackModel, type StackModel } from "./model";

/**
 * The stack model for the current locale.
 *
 * Projects use the same query key as the Projects section, so the two share one
 * request and one cache entry. Until projects arrive the model has layers and
 * tools but no threads; both renderings must handle that state.
 */
export function useStackModel(): StackModel {
  const { i18n } = useTranslation();
  const locale = (i18n.language === "ar" ? "ar" : "en") as Locale;
  const rows = useSkillRows();
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects", locale],
    queryFn: () => fetchProjects(locale),
    staleTime: 1000 * 60 * 5,
  });
  return useMemo(() => buildStackModel(rows, projects), [rows, projects]);
}
