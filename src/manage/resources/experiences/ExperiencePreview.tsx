import { useId, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FaArrowRight } from "react-icons/fa";
import i18n from "@/i18n";
import type { Experience } from "@/lib/supabase";
import CompanyLogo from "@/components/Experience/CompanyLogo";
import "@/components/Experience/experience.css";
import { cn } from "@/manage/lib/cn";
import { compareByStart, formatMonth, isCompleteMonth, type ExperienceValues } from "./model";
// Inlined and rendered as a <style> inside the preview (not a side-effect
// import), so it leaves <head> with the CMS instead of lingering on the
// public site after the editor has been opened once.
import previewCss from "./preview.css?inline";

export type PreviewLang = "en" | "ar";

type Props = {
  values: ExperienceValues;
  /** The record being edited (excluded from the neighbours). */
  id?: string;
  /** Every role, to place this one between its real neighbours. */
  all: Experience[];
  lang: PreviewLang;
  onLangChange: (lang: PreviewLang) => void;
  className?: string;
};

const pick = (en: string, ar: string, lang: PreviewLang) => (lang === "ar" ? ar.trim() || en.trim() : en.trim() || ar.trim());

/**
 * The role as the landing's Experience timeline renders it, in either
 * language, with the roles before and after it faded around it. Built from
 * the landing's own pieces: its .exp-* stylesheet, CompanyLogo, its date
 * format and its strings ("Present", "CURRENT", "View role").
 */
export function ExperiencePreview({ values, id, all, lang, onLangChange, className }: Props) {
  const { t } = useTranslation("cms");
  const tl = useMemo(() => i18n.getFixedT(lang, "translation"), [lang]);
  const titleId = `exp-preview-${useId().replace(/:/g, "")}`;

  const draft = useMemo<Experience & { __draft: true }>(
    () => ({
      __draft: true,
      id: id ?? "__draft",
      slug: values.slug,
      company_name: values.company_name.trim(),
      company_logo_url: values.company_logo_url || null,
      role: pick(values.role_en, values.role_ar, lang),
      description: pick(values.description_en, values.description_ar, lang) || null,
      location: pick(values.location_en, values.location_ar, lang) || null,
      start_date: isCompleteMonth(values.start) ? `${values.start}-01` : "",
      end_date: values.is_current || !isCompleteMonth(values.end) ? null : `${values.end}-01`,
      is_current: values.is_current,
    }),
    [values, id, lang],
  );

  // The draft between its chronological neighbours. Without a start date
  // yet, it sits at the top, where a new role usually lands.
  const rows = useMemo(() => {
    const others = all
      .filter((e) => e.id !== id)
      .map((e) => ({
        ...e,
        role: (lang === "ar" ? e.role_ar || e.role_en : e.role_en || e.role_ar) || e.role,
        location: (lang === "ar" ? e.location_ar || e.location_en : e.location_en || e.location_ar) || null,
        description: null,
      }))
      .sort(compareByStart);
    const at = draft.start_date ? others.findIndex((e) => compareByStart(draft, e) < 0) : 0;
    const index = at === -1 ? others.length : at;
    return [others[index - 1], draft, others[index]].filter(Boolean) as Experience[];
  }, [all, id, draft, lang]);

  return (
    <section aria-labelledby={titleId} className={cn("flex flex-col gap-3", className)}>
      <style>{previewCss}</style>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="cms-label">
          {t("experiences.preview.label")}
        </h2>
        <div role="group" aria-label={t("experiences.preview.language")} className="inline-flex rounded-control border border-border bg-surface p-0.5">
          {(["en", "ar"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => onLangChange(l)}
              className={cn(
                "h-6 rounded-chip px-2 font-mono text-2xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                lang === l && "bg-selected text-foreground",
              )}
            >
              <span aria-hidden>{l.toUpperCase()}</span>
              <span className="sr-only">{t(`common.form.bilingual.${l}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} className="overflow-hidden rounded-panel border border-border bg-background px-2 py-4">
        <div className="exp-timeline cms-exp-preview">
          <div className="exp-rail" aria-hidden>
            <span className="exp-rail-track" />
          </div>
          <ol className="exp-list">
            {rows.map((exp) => (
              <Row key={exp.id} exp={exp} lang={lang} isDraft={"__draft" in exp} tl={tl} />
            ))}
          </ol>
        </div>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{t("experiences.preview.phoneNote")}</p>
    </section>
  );
}

function Row({ exp, lang, isDraft, tl }: { exp: Experience; lang: PreviewLang; isDraft: boolean; tl: (k: string) => string }) {
  const { t } = useTranslation("cms");
  const start = exp.start_date ? formatMonth(exp.start_date, lang) : "";
  const end = exp.end_date ? formatMonth(exp.end_date, lang) : exp.is_current || !isDraft ? tl("experience.present") : "";
  const placeholderDate = t("experiences.preview.placeholderDate", { lng: lang });

  return (
    <li
      className="exp-row"
      data-current={exp.is_current || undefined}
      data-lit={isDraft || undefined}
      data-draft={isDraft || undefined}
      data-neighbour={isDraft ? undefined : ""}
      aria-hidden={isDraft ? undefined : true}
    >
      <div className="exp-node" aria-hidden>
        <span className="exp-dot" />
      </div>
      <div className="exp-entry">
        <p className="exp-meta">
          <span className={cn("exp-when-start", !start && "is-placeholder")}>{start || placeholderDate}</span>
          <span className="exp-when-sep" aria-hidden>
            —
          </span>
          <span className={cn("exp-when-end", !end && "is-placeholder")} data-current={exp.is_current || undefined}>
            {end || placeholderDate}
          </span>
          {exp.location && <span className="exp-meta-place">{exp.location}</span>}
        </p>
        <div className="exp-head">
          <span aria-hidden className="exp-logo">
            <CompanyLogo name={exp.company_name || "?"} logo_url={exp.company_logo_url} size={40} />
          </span>
          <h3 className={cn("exp-title", !exp.company_name && "is-placeholder")}>
            {exp.company_name || t("experiences.preview.placeholderCompany", { lng: lang })}
          </h3>
          {exp.is_current && (
            <span className="exp-current">
              <span className="exp-current-dot" aria-hidden />
              {tl("experience.current")}
            </span>
          )}
        </div>
        <div className="exp-body">
          <p className={cn("exp-role", !exp.role && "is-placeholder")}>{exp.role || t("experiences.preview.placeholderRole", { lng: lang })}</p>
          {exp.description && <p className="exp-desc">{exp.description}</p>}
          {isDraft && (
            <span className="card-cue exp-cue" aria-hidden>
              {tl("experience.viewRole")}
              <FaArrowRight className="card-cue-arrow" size={10} />
            </span>
          )}
        </div>
      </div>
    </li>
  );
}
