import type { SkillGroup } from "@/lib/supabase";

/** A layer's display name in `lang`, falling back to the other language, then the slug. */
export function layerName(group: SkillGroup, lang: "en" | "ar"): string {
  const own = lang === "ar" ? group.name_ar : group.name_en;
  const other = lang === "ar" ? group.name_en : group.name_ar;
  return own?.trim() || other?.trim() || group.slug;
}
