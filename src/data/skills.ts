import type { SkillRow } from "../lib/supabase";

/**
 * The stack list as it ships in the bundle.
 *
 * This is the `initialData` for the skills query, not dead weight: the
 * carousel sits high on the page, so swapping instant static content for a
 * spinner would be a real regression. The section paints immediately from
 * here and reconciles silently once Supabase answers — and still renders
 * correctly if Supabase is unreachable.
 *
 * Same pattern `useProfile` already uses with `me.json`.
 *
 * Kept in step with supabase/migrations/0008_stack_layers.sql: six stack
 * layers, top (what users touch) to bottom (the languages under everything).
 */

let seq = 0;
const skill = (
  name: string,
  icon_key: string,
  color: string,
  group_id: number,
): SkillRow["skills"][number] => ({
  id: `static-${seq++}`,
  name,
  group_id,
  icon_key,
  icon_url: null,
  color,
  sort_order: seq,
  is_visible: true,
});

export const staticSkillRows: SkillRow[] = [
  {
    group: { id: 1, slug: "interface", name: "Interface", sort_order: 0, direction: "left", speed_s: 40 },
    skills: [
      skill("Next.js", "SiNextdotjs", "#a5b4fc", 1),
      skill("Tailwind CSS", "SiTailwindcss", "#06B6D4", 1),
      skill("React JS", "FaReact", "#61DAFB", 1),
      skill("Angular", "SiAngular", "#DD0031", 1),
      skill("Web Components", "SiWebcomponentsdotorg", "#29ABE2", 1),
      skill("Vue", "SiVuedotjs", "#4FC08D", 1),
    ],
  },
  {
    group: { id: 2, slug: "mobile", name: "Mobile", sort_order: 1, direction: "left", speed_s: 40 },
    skills: [
      skill("Expo", "SiExpo", "#94a3b8", 2),
      skill("React Native", "TbBrandReactNative", "#61DAFB", 2),
      skill("Flutter", "RiFlutterFill", "#54C5F8", 2),
    ],
  },
  {
    group: { id: 3, slug: "services", name: "Services", sort_order: 2, direction: "left", speed_s: 40 },
    skills: [
      skill("NestJS", "SiNestjs", "#E0234E", 3),
      skill("FastAPI", "SiFastapi", "#009688", 3),
      skill("Express JS", "SiExpress", "#94a3b8", 3),
      skill("Strapi", "SiStrapi", "#8B5CF6", 3),
      skill("tRPC", "SiTrpc", "#2596BE", 3),
      skill("Flask", "SiFlask", "#94a3b8", 3),
    ],
  },
  {
    group: { id: 4, slug: "data", name: "Data", sort_order: 3, direction: "left", speed_s: 40 },
    skills: [
      skill("Firestore", "SiFirebase", "#FFCA28", 4),
      skill("Prisma", "SiPrisma", "#94a3b8", 4),
      skill("PostgreSQL", "SiPostgresql", "#4169E1", 4),
      skill("Drizzle ORM", "SiDrizzle", "#C5F74F", 4),
      skill("Redis", "SiRedis", "#FF4438", 4),
      skill("MinIO", "SiMinio", "#C72E49", 4),
      skill("MySQL", "SiMysql", "#4479A1", 4),
      skill("SQLite", "SiSqlite", "#44A8C2", 4),
      skill("MongoDB", "SiMongodb", "#47A248", 4),
    ],
  },
  {
    group: { id: 5, slug: "tooling", name: "Tooling & AI", sort_order: 4, direction: "left", speed_s: 40 },
    skills: [
      skill("Docker", "SiDocker", "#2496ED", 5),
      skill("Postman", "SiPostman", "#FF6C37", 5),
      skill("Git", "SiGit", "#F05032", 5),
      skill("Gemini", "SiGooglegemini", "#8E75B2", 5),
      skill("Vite", "SiVite", "#646CFF", 5),
    ],
  },
  {
    group: { id: 6, slug: "languages", name: "Languages", sort_order: 5, direction: "left", speed_s: 40 },
    skills: [
      skill("TypeScript", "SiTypescript", "#3178C6", 6),
      skill("JavaScript", "IoLogoJavascript", "#F7DF1E", 6),
      skill("HTML5", "SiHtml5", "#E34F26", 6),
      skill("Python", "SiPython", "#3776AB", 6),
      skill("Dart", "SiDart", "#0175C2", 6),
      skill("PHP", "FaPhp", "#8993BE", 6),
      skill("CSS3", "SiCss", "#1572B6", 6),
    ],
  },
];

/** i18n keys for the seeded group slugs, so static rows stay translated. */
export const staticGroupLabelKeys: Record<string, string> = {
  interface: "skills.layer.interface",
  mobile: "skills.layer.mobile",
  services: "skills.layer.services",
  data: "skills.layer.data",
  tooling: "skills.layer.tooling",
  languages: "skills.layer.languages",
};
