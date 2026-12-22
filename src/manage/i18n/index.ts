/**
 * CMS strings live in their own i18next namespace, `cms`, assembled from one
 * module per area so parallel work never touches the same file (and never
 * touches src/i18n/locales/*.json):
 *
 *   common.ts       shell, palette, forms, tables, toasts, login  → t("common.…")
 *   projects.ts     → t("projects.…")
 *   experiences.ts  → t("experiences.…")
 *   skills.ts       → t("skills.…")      (skills + categories)
 *   profile.ts      → t("profile.…")
 *   overview.ts     → t("overview.…")
 *
 * In a component:
 *
 *   const { t } = useTranslation("cms");      // or: useCmsTranslation()
 *   t("projects.list.title");
 *   t("common.actions.save");
 *
 * Interpolation and plurals are standard i18next ({{name}}, key_one/key_other).
 * Importing this module registers the bundles (side effect); the shell does it
 * once, so screens only need useTranslation("cms").
 */
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import common from "./common";
import projects from "./projects";
import experiences from "./experiences";
import skills from "./skills";
import profile from "./profile";
import overview from "./overview";

export const CMS_NS = "cms";

const areas = { common, projects, experiences, skills, profile, overview };

for (const lang of ["en", "ar"] as const) {
  const bundle = Object.fromEntries(Object.entries(areas).map(([area, m]) => [area, m[lang]]));
  // deep + overwrite, so HMR edits replace the previous strings.
  i18n.addResourceBundle(lang, CMS_NS, bundle, true, true);
}

/** `useTranslation("cms")`, spelled once. */
export function useCmsTranslation() {
  return useTranslation(CMS_NS);
}
