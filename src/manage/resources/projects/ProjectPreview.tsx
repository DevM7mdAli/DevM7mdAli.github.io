import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { FaArrowRight, FaExternalLinkAlt, FaGithub } from "react-icons/fa";
import type { Experience, Project, ProjectCategory, Skill } from "@/lib/supabase";
import InfoPart from "@/components/projects/InfoPart";
import { SHOWCASE_PRESET_COLORS } from "@/components/projects/FeaturedProjectStack";
import { cn } from "@/manage/lib/cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/manage/ui/tabs";
import type { Lang, ProjectValues } from "./model";

type Props = {
  values: ProjectValues;
  skills: Skill[];
  categories: ProjectCategory[];
  experiences: Experience[];
  /** This project's place among featured projects (0-based) and their count. */
  walkIndex: number;
  walkTotal: number;
  /** Position in the archive grid (0-based), shown as the card's mono index. */
  cardIndex: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
const pick = (lang: Lang, en?: string | null, ar?: string | null) => ((lang === "ar" ? ar || en : en || ar) ?? "").trim();

/** The form's values as the public site would receive them for `lang`. */
function toPublicProject(v: ProjectValues, lang: Lang, skills: Skill[], categories: ProjectCategory[], experiences: Experience[], untitled: string): Project {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const cat = categories.find((c) => String(c.id) === v.category_id);
  const exp = experiences.find((e) => e.id === v.experience_id);
  return {
    id: "preview",
    slug: v.slug || "preview",
    image_url: v.image_url || null,
    github_url: v.github_url.trim() || null,
    live_url: v.live_url.trim() || null,
    title: pick(lang, v.title_en, v.title_ar) || untitled,
    description: pick(lang, v.description_en, v.description_ar),
    category: cat ? { ...cat, name: pick(lang, cat.name_en, cat.name_ar) || cat.slug } : null,
    skills: v.skill_ids.map((id) => byId.get(id)).filter((s): s is Skill => Boolean(s)),
    associated_work: exp
      ? { id: exp.id, slug: exp.slug, company_name: exp.company_name, role: pick(lang, exp.role_en, exp.role_ar) || exp.role, is_current: exp.is_current }
      : null,
    is_featured: v.is_featured,
    showcase_image_url: v.showcase_image_url || null,
    showcase_color: v.showcase_color.trim() || null,
  };
}

/** Renders `children` with the landing's strings in `lang`, independent of the CMS language. */
function PreviewLocale({ lang, children }: { lang: Lang; children: ReactNode }) {
  const { i18n } = useTranslation();
  const instance = useMemo(() => i18n.cloneInstance({ lng: lang }), [i18n, lang]);
  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}

/** Not focusable or clickable: links inside the preview would leave the editor. */
const inert = { inert: "" } as Record<string, string>;

/**
 * Live preview beside the editor (xl and up). The card is the landing's real
 * InfoPart; the walk is a faithful still of the featured walk's copy over
 * its stage (the WebGL scene itself is not mounted), drawn at desktop size
 * and scaled to fit, with the landing's own classes and tokens.
 */
export function ProjectPreview({ values, skills, categories, experiences, walkIndex, walkTotal, cardIndex }: Props) {
  const { t, i18n } = useTranslation("cms");
  const [lang, setLang] = useState<Lang>(i18n.language === "ar" ? "ar" : "en");
  const [tab, setTab] = useState("card");
  const project = useMemo(
    () => toPublicProject(values, lang, skills, categories, experiences, t("projects.editor.untitled")),
    [values, lang, skills, categories, experiences, t],
  );

  return (
    <section aria-labelledby="project-preview-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="project-preview-title" className="cms-label">
          {t("projects.preview.title")}
        </h2>
        <div role="group" aria-label={t("projects.preview.language")} className="inline-flex rounded-control border border-border bg-surface p-0.5">
          {(["en", "ar"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              lang={l}
              className={cn(
                "h-6 min-w-9 rounded-chip px-2 font-mono text-2xs uppercase text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                lang === l && "bg-selected text-foreground",
              )}
            >
              <span aria-hidden>{l === "en" ? "EN" : "ع"}</span>
              <span className="sr-only">{t(`common.form.bilingual.${l}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="card">{t("projects.preview.card")}</TabsTrigger>
          <TabsTrigger value="walk">{t("projects.preview.showcase")}</TabsTrigger>
        </TabsList>

        <TabsContent value="card" className="mt-4 flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">{t("projects.preview.cardHint")}</p>
          <PreviewLocale lang={lang}>
            <div dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} className="flex" {...inert}>
              {/* Remount when the cover changes: InfoPart measures its image once. */}
              <InfoPart key={`${lang}:${project.image_url}`} project={project} index={cardIndex} showFeaturedBadge titleAs="h3" />
            </div>
          </PreviewLocale>
        </TabsContent>

        <TabsContent value="walk" className="mt-4 flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">{values.is_featured ? t("projects.preview.showcaseHint") : t("projects.preview.notFeatured")}</p>
          <PreviewLocale lang={lang}>
            <WalkStill project={project} lang={lang} index={walkIndex} total={walkTotal} dimmed={!values.is_featured} />
          </PreviewLocale>
        </TabsContent>
      </Tabs>
    </section>
  );
}

/* ── Walk still ─────────────────────────────────────────── */

const STAGE_W = 1280;
const STAGE_H = 800;

function useScaleToWidth(designWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / designWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [designWidth]);
  return { ref, scale };
}

function monogram(title: string) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "P";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function WalkStill({ project, lang, index, total, dimmed }: { project: Project; lang: Lang; index: number; total: number; dimmed: boolean }) {
  const { t } = useTranslation();
  const { ref, scale } = useScaleToWidth(STAGE_W);
  const rtl = lang === "ar";
  const n = Math.max(total, 1);
  const i = Math.max(index, 0);
  const accent = project.showcase_color || SHOWCASE_PRESET_COLORS[i % SHOWCASE_PRESET_COLORS.length];
  const screen = project.showcase_image_url || project.image_url;
  const [failed, setFailed] = useState<string | null>(null);
  const showImg = screen && failed !== screen;

  return (
    <div
      ref={ref}
      className={cn("relative w-full overflow-hidden rounded-panel border border-border transition-[filter,opacity]", dimmed && "opacity-60 grayscale")}
      style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
      {...inert}
    >
      {/* Drawn at desktop size, then scaled: physical left/origin on purpose. */}
      <div
        dir={rtl ? "rtl" : "ltr"}
        lang={lang}
        className="walk-stage absolute top-0 overflow-hidden"
        style={{ left: 0, width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "0 0" }}
      >
        <div className="absolute inset-0 walk-poster" />

        {/* The commit line the camera travels along. */}
        <div
          className="absolute inset-x-0"
          style={{ top: 470, height: 2, background: `linear-gradient(90deg, transparent, ${accent}88 30%, #ffffffaa 50%, ${accent}88 70%, transparent)`, boxShadow: `0 0 24px ${accent}` }}
        />

        {/* The parked screen. */}
        <div className="absolute" style={{ top: 90, insetInlineEnd: 110, width: 640, perspective: 1400 }}>
          <div
            className="relative overflow-hidden"
            style={{
              aspectRatio: "16 / 10",
              borderRadius: 18,
              border: `3px solid ${accent}`,
              background: "#0d0e12",
              boxShadow: `0 0 0 1px rgba(255,255,255,0.06), 0 0 90px -10px ${accent}, 0 40px 80px -30px rgba(0,0,0,0.9)`,
              transform: `rotateY(${rtl ? 12 : -12}deg) rotateX(4deg)`,
            }}
          >
            {showImg ? (
              <img src={screen!} alt="" className="absolute inset-0 size-full object-cover" onError={() => setFailed(screen)} />
            ) : (
              <div className="absolute inset-0 grid place-items-center" style={{ background: `radial-gradient(80% 80% at 50% 30%, ${accent}55, #0d0e12)` }}>
                <span style={{ fontFamily: "var(--font-display)", fontSize: 120, fontWeight: 700, color: "rgba(255,255,255,0.85)" }}>{monogram(project.title)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="absolute inset-0 walk-shade" />

        <div className="absolute inset-0 flex flex-col justify-end gap-8" style={{ padding: "112px 64px 48px" }}>
          <article className="flex max-w-xl flex-col gap-4">
            <span className="section-label" style={{ color: "var(--color-signal)" }}>
              {pad(i + 1)} / {pad(n)}
              {project.associated_work && (
                <span style={{ color: "var(--color-muted)" }}>
                  {"  ·  "}
                  {project.associated_work.company_name}
                </span>
              )}
            </span>
            <h3 className="walk-title" style={{ fontSize: "5.5rem" }}>
              {project.title}
            </h3>
            {project.description && (
              <p className="line-clamp-2 text-base leading-relaxed" style={{ color: "var(--color-muted)" }}>
                {project.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="btn-signal inline-flex h-11 items-center gap-2 rounded-full pe-4 ps-5 text-sm font-semibold">
                {t("projects.viewDetails")}
                <span className="flex rtl:-scale-x-100">
                  <FaArrowRight size={11} />
                </span>
              </span>
              {project.live_url && (
                <span className="walk-icon-btn flex h-11 w-11 items-center justify-center rounded-full">
                  <FaExternalLinkAlt size={13} />
                </span>
              )}
              {project.github_url && (
                <span className="walk-icon-btn flex h-11 w-11 items-center justify-center rounded-full">
                  <FaGithub size={15} />
                </span>
              )}
            </div>
          </article>

          {/* Progress rail. */}
          <div className="relative h-6">
            <div className="absolute inset-x-0 top-1/2 h-px" style={{ background: "var(--color-border)" }} />
            <div
              className="absolute top-1/2 h-px"
              style={{ insetInlineStart: 0, width: `${((i + 0.5) / n) * 100}%`, background: "var(--color-signal)" }}
            />
            {Array.from({ length: n }).map((_, k) => (
              <span
                key={k}
                className="absolute top-1/2 -translate-y-1/2 rounded-full"
                style={{
                  insetInlineStart: `calc(${((k + 0.5) / n) * 100}% - 5px)`,
                  width: 10,
                  height: 10,
                  background: k === i ? "var(--color-signal)" : "var(--color-bg)",
                  border: "1.5px solid var(--color-signal)",
                  boxShadow: k === i ? "0 0 0 4px var(--color-signal-soft)" : undefined,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
