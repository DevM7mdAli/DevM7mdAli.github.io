import ProjectGrid from "./ProjectGrid";
import ProjectWalk from "../walk/ProjectWalk";
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Reveal } from "../../motion/Reveal";
import SectionHeader from "../SectionHeader";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FaArrowDown, FaArrowRight } from "react-icons/fa";
import { fetchProjects, type Locale, type Project } from "../../lib/supabase";
import "./projects.css";

const PAGE_SIZE = 6;
const LOAD_STEP = 3;

const PILL_SPRING = { type: "spring", duration: 0.6, bounce: 0.14 } as const;

function ViewAllLink({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Link to="/projects" className={`archive-link ${className}`}>
      <span>{t("projects.viewAll")}</span>
      <FaArrowRight size={10} className="archive-link-arrow" aria-hidden />
    </Link>
  );
}

type Tab = { id: number | null; name: string; count: number };

/** Category filter: a pill segmented control whose active pill slides. */
function FilterTabs({
  tabs,
  activeId,
  onChange,
}: {
  tabs: Tab[];
  activeId: number | null;
  onChange: (id: number | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="archive-filter-scroller">
      <div role="group" aria-label={t("projects.filterLabel")} className="archive-filter">
        {tabs.map((tab) => {
          const active = activeId === tab.id;
          return (
            <button
              key={tab.id ?? "all"}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(tab.id)}
              className="archive-filter-btn"
            >
              {active && (
                <motion.span
                  layoutId="archive-filter-pill"
                  className="archive-filter-pill"
                  transition={PILL_SPRING}
                  aria-hidden
                />
              )}
              <span className="relative">{tab.name}</span>
              <span className="archive-filter-count relative">{tab.count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ProjectCard() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "ar" ? "ar" : "en") as Locale;

  // Filter on category id rather than the translated name: two categories can
  // share a localized label, and a name-based filter resets on every language
  // switch because the label itself changes.
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);

  const selectCategory = (id: number | null) => {
    // Reset pagination in the same render as the filter, so the grid never
    // shows one frame of the new category at the old page size.
    setCategoryId(id);
    setVisible(PAGE_SIZE);
  };

  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ["projects", locale],
    queryFn: () => fetchProjects(locale),
    staleTime: 1000 * 60 * 5,
  });

  const featuredProjects = projects.filter((p) => p.is_featured);
  const nonFeaturedProjects = projects.filter((p) => !p.is_featured);
  const hasFeatured = featuredProjects.length > 0;

  const categories = Array.from(
    new Map(
      projects.filter((p) => p.category).map((p) => [p.category!.id, p.category!]),
    ).values(),
  );

  const filterTabs: Tab[] = [
    {
      id: null,
      name: t("projects.all"),
      count: hasFeatured ? nonFeaturedProjects.length : projects.length,
    },
    ...categories.map((cat) => ({
      id: cat.id as number | null,
      name: cat.name,
      count: projects.filter((p) => p.category?.id === cat.id).length,
    })),
  ];

  // When "All" is active and featured cards are already showcased directly
  // above, show the remaining projects below to avoid immediate duplication.
  // Selecting a specific category filters across all projects so every tab is complete.
  const allFiltered =
    categoryId === null
      ? hasFeatured
        ? nonFeaturedProjects
        : projects
      : projects.filter((p) => p.category?.id === categoryId);

  const shown = allFiltered.slice(0, visible);
  const hasMore = allFiltered.length > visible;
  const progress = allFiltered.length ? (shown.length / allFiltered.length) * 100 : 0;
  const showArchive = nonFeaturedProjects.length > 0 || !hasFeatured;

  return (
    /* Plain, untransformed <section>: nav jumps measure it, and the walk's
       sticky stage must not sit inside a transformed or clipping box. */
    <section id="projects" className="w-full">
      <div className="flex flex-col gap-16 sm:gap-24">
        <SectionHeader
          index="04"
          label={t("projects.label")}
          title={t("projects.title")}
          subtitle={t("projects.subtitle")}
          aside={<ViewAllLink className="self-start" />}
        />

        {isLoading ? (
          <div className="flex justify-center py-16" role="status" aria-label={t("projects.loading")}>
            <div
              className="w-9 h-9 rounded-full border-2 animate-spin"
              style={{ borderColor: "var(--color-border)", borderTopColor: "var(--color-signal)" }}
            />
          </div>
        ) : (
          <>
            {/* Flagged projects: the scroll-driven 3D walk (falls back to the
                stacked cards for reduced motion or no WebGL). Full-bleed, so
                it is left out of any Reveal transform. */}
            {hasFeatured && <ProjectWalk projects={featuredProjects} />}

            {showArchive && (
              <div className="flex flex-col gap-10 sm:gap-12">
                <Reveal className="flex flex-col gap-7">
                  <div className="archive-rule">
                    <span className="commit-dot" aria-hidden />
                    <span className="section-label">{t("projects.archiveLabel")}</span>
                    <span className="archive-rule-line" aria-hidden />
                    <span className="section-label" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {t("projects.archiveCount", { count: filterTabs[0].count })}
                    </span>
                  </div>

                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                    {hasFeatured && (
                      <div className="flex flex-col gap-2.5 max-w-md">
                        <h3 className="archive-title">{t("projects.moreTitle")}</h3>
                        <p className="text-sm sm:text-base" style={{ color: "var(--color-muted)" }}>
                          {t("projects.moreSubtitle")}
                        </p>
                      </div>
                    )}
                    {filterTabs.length > 1 && (
                      <FilterTabs tabs={filterTabs} activeId={categoryId} onChange={selectCategory} />
                    )}
                  </div>
                </Reveal>

                <ProjectGrid
                  projects={shown}
                  staggerFrom={visible - LOAD_STEP}
                  showFeaturedBadge={categoryId !== null}
                  titleAs={hasFeatured ? "h4" : "h3"}
                />

                {/* Progress drawn as a commit line: the head dot travels as
                    more of the archive is loaded. */}
                {allFiltered.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-8 pt-2">
                    <p className="archive-counter shrink-0" aria-live="polite">
                      {hasMore
                        ? t("projects.showing", { shown: shown.length, total: allFiltered.length })
                        : t("projects.allLoaded", { count: allFiltered.length })}
                    </p>
                    <div className="archive-progress flex-1" aria-hidden>
                      <span className="archive-progress-fill" style={{ width: `${progress}%` }} />
                      <span className="archive-progress-head" style={{ insetInlineStart: `${progress}%` }} />
                    </div>
                    {hasMore ? (
                      <button
                        type="button"
                        onClick={() => setVisible((v) => v + LOAD_STEP)}
                        className="btn-ghost group self-start sm:self-auto inline-flex items-center gap-2.5 h-11 px-6 rounded-full text-sm font-semibold"
                      >
                        {t("projects.loadMore")}
                        <FaArrowDown
                          size={11}
                          aria-hidden
                          className="transition-transform duration-300 motion-safe:group-hover:translate-y-0.5"
                          style={{ color: "var(--color-signal)" }}
                        />
                      </button>
                    ) : (
                      <Link
                        to="/projects"
                        className="btn-ghost group self-start sm:self-auto inline-flex items-center gap-2.5 h-11 px-6 rounded-full text-sm font-semibold"
                      >
                        {t("projects.viewAll")}
                        <span className="flex rtl:-scale-x-100">
                          <FaArrowRight
                            size={11}
                            aria-hidden
                            className="transition-transform duration-300 motion-safe:group-hover:translate-x-1"
                            style={{ color: "var(--color-signal)" }}
                          />
                        </span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Every project is featured: still offer the full index. */}
            {hasFeatured && nonFeaturedProjects.length === 0 && (
              <div className="flex justify-center">
                <ViewAllLink />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
