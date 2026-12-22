import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/manage/lib/cn";

export type PageHeaderProps = {
  /** Mono, uppercase eyebrow, e.g. "Content". The landing's section label. */
  label?: ReactNode;
  /** Page title (renders the screen's single <h1>). */
  title: ReactNode;
  /** One or two sentences under the title. */
  description?: ReactNode;
  /** Buttons at the end side (primary action last). */
  actions?: ReactNode;
  /** Small trailing metadata after the label, e.g. "12 items". */
  meta?: ReactNode;
  /** document.title; defaults to `title` when it is a string. */
  documentTitle?: string;
  className?: string;
};

/**
 * The landing's SectionHeader, compacted for a tool: label + hairline rule,
 * a display-face title, muted description, actions to the end side.
 */
export function PageHeader({ label, title, description, actions, meta, documentTitle, className }: PageHeaderProps) {
  const { t } = useTranslation("cms");
  const docTitle = documentTitle ?? (typeof title === "string" ? title : undefined);

  useEffect(() => {
    if (!docTitle) return;
    const prev = document.title;
    document.title = `${docTitle} · ${t("common.brand.name")}`;
    return () => {
      document.title = prev;
    };
  }, [docTitle, t]);

  return (
    <header className={cn("flex flex-col gap-4", className)}>
      {(label || meta) && (
        <div className="flex items-center gap-3">
          {label && <span className="cms-label">{label}</span>}
          <span aria-hidden className="h-px flex-1 bg-border" />
          {meta && <bdi className="cms-label">{meta}</bdi>}
        </div>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-display text-2xl font-semibold leading-tight tracking-[calc(-0.02em*var(--tracking-scale))] text-foreground sm:text-[1.75rem] rtl:leading-snug">
            {title}
          </h1>
          {description && <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
