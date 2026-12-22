import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { IconType } from "react-icons";
import {
  LuArrowRight,
  LuArrowUpRight,
  LuBriefcase,
  LuChevronDown,
  LuFolderKanban,
  LuFolderPlus,
  LuPlus,
  LuTriangleAlert,
  LuUserRound,
} from "react-icons/lu";
import {
  fetchAdminExperiences,
  fetchAdminProjects,
  fetchAdminSkillGroups,
  fetchAdminSkills,
  fetchCategoriesOrThrow,
  fetchProfileSettingsOrThrow,
} from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";
import { cn } from "@/manage/lib/cn";
import { EmptyState, Page, PageHeader, StatusDot, type StatusDotVariant } from "@/manage/components";
import { Button } from "@/manage/ui/button";
import { Skeleton } from "@/manage/ui/skeleton";
import { runChecks, type AffectedItem, type CheckResult, type HealthData, type Severity } from "./checks";

const STALE = 60_000;

/** Every query the dashboard reads, on the same keys the editors invalidate. */
function useHealthData() {
  const queries = {
    projects: useQuery({ queryKey: cmsKeys.projects, queryFn: fetchAdminProjects, staleTime: STALE }),
    experiences: useQuery({ queryKey: cmsKeys.experiences, queryFn: fetchAdminExperiences, staleTime: STALE }),
    skills: useQuery({ queryKey: cmsKeys.skills, queryFn: fetchAdminSkills, staleTime: STALE }),
    groups: useQuery({ queryKey: cmsKeys.skillGroups, queryFn: fetchAdminSkillGroups, staleTime: STALE }),
    categories: useQuery({ queryKey: cmsKeys.categories, queryFn: fetchCategoriesOrThrow, staleTime: STALE }),
    profile: useQuery({ queryKey: cmsKeys.profile, queryFn: fetchProfileSettingsOrThrow, staleTime: STALE }),
  };
  const all = Object.values(queries);
  const failed = all.filter((q) => q.isError);
  const loading = all.some((q) => q.isPending && !q.isError);
  const ready = !loading && failed.length === 0;
  const d = {
    projects: queries.projects.data,
    experiences: queries.experiences.data,
    skills: queries.skills.data,
    groups: queries.groups.data,
    categories: queries.categories.data,
    profile: queries.profile.data,
  };
  const data = useMemo<HealthData | null>(
    () =>
      ready
        ? {
            projects: d.projects ?? [],
            experiences: d.experiences ?? [],
            skills: d.skills ?? [],
            groups: d.groups ?? [],
            categories: d.categories ?? [],
            profile: d.profile ?? null,
          }
        : null,
    [ready, d.projects, d.experiences, d.skills, d.groups, d.categories, d.profile], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return {
    data,
    loading,
    error: failed[0]?.error ?? null,
    retry: () => failed.forEach((q) => void q.refetch()),
    retrying: failed.some((q) => q.isFetching),
  };
}

export default function OverviewPage() {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language === "ar" ? "ar" : "en";
  const { data, loading, error, retry, retrying } = useHealthData();
  const health = useMemo(() => (data ? runChecks(data, { lang }) : null), [data, lang]);

  return (
    <Page>
      <PageHeader label={t("common.brand.tagline")} title={t("common.nav.overview")} description={t("overview.header.description")} />

      {error ? (
        <EmptyState
          icon={LuTriangleAlert}
          title={t("overview.errors.title")}
          description={
            <>
              {t("overview.errors.description")}
              <span className="mt-1 block font-mono text-2xs">{error.message}</span>
            </>
          }
          action={
            <Button variant="outline" onClick={retry} pending={retrying}>
              {t("common.actions.retry")}
            </Button>
          }
        />
      ) : (
        <>
          <StatsRow data={data} />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
            {loading || !health ? <HealthSkeleton /> : <HealthPanel failing={health.failing} passed={health.passed} />}
            <div className="flex flex-col gap-6">
              <QuickActions />
              <RecentlyAdded data={data} />
            </div>
          </div>
        </>
      )}
    </Page>
  );
}

/* ── Stats ───────────────────────────────────────────── */

function StatsRow({ data }: { data: HealthData | null }) {
  const { t } = useTranslation("cms");
  const current = data?.experiences.filter((e) => e.is_current).length ?? 0;
  const usedGroups = data ? new Set(data.skills.filter((s) => s.is_visible !== false).map((s) => s.group_id).filter((g) => g != null)).size : 0;
  const stats: { key: string; to: string; label: string; value?: number; caption?: string }[] = [
    {
      key: "projects",
      to: "/manage/projects",
      label: t("overview.stats.projects"),
      value: data?.projects.length,
      caption: data ? t("overview.stats.projectsCaption", { count: new Set(data.projects.map((p) => p.category_id).filter(Boolean)).size }) : undefined,
    },
    { key: "featured", to: "/manage/projects", label: t("overview.stats.featured"), value: data?.projects.filter((p) => p.is_featured).length, caption: t("overview.stats.featuredCaption") },
    {
      key: "experiences",
      to: "/manage/experience",
      label: t("overview.stats.experiences"),
      value: data?.experiences.length,
      caption: data ? (current ? t("overview.stats.experiencesCaption", { count: current }) : t("overview.stats.experiencesCaptionNone")) : undefined,
    },
    { key: "skills", to: "/manage/skills", label: t("overview.stats.skills"), value: data?.skills.length, caption: data ? t("overview.stats.skillsCaption", { count: usedGroups }) : undefined },
    { key: "categories", to: "/manage/categories", label: t("overview.stats.categories"), value: data?.categories.length, caption: t("overview.stats.categoriesCaption") },
  ];

  return (
    <section aria-label={t("overview.stats.label")}>
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-border bg-border shadow-panel lg:grid-cols-5">
        {stats.map((s, i) => (
          <li key={s.key} className={cn("bg-card", i === 0 && "col-span-2 lg:col-span-1")}>
            <Link
              to={s.to}
              className="group flex h-full flex-col gap-3 p-4 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="cms-label">{s.label}</span>
                <LuArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 rtl:-scale-x-100" aria-hidden />
              </span>
              <span className="flex flex-col gap-0.5">
                {s.value === undefined ? (
                  <Skeleton className="h-8 w-12" />
                ) : (
                  <span className="font-display text-[1.75rem] font-semibold leading-8 tabular-nums tracking-[calc(-0.02em*var(--tracking-scale))] text-foreground">
                    {s.value}
                  </span>
                )}
                <span className="min-h-4 truncate text-xs text-muted-foreground">{s.caption ?? (s.value === undefined ? "" : "\u00a0")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Health checks ───────────────────────────────────── */

const DOT: Record<Severity, StatusDotVariant> = { critical: "danger", warning: "ring", notice: "muted" };
const VISIBLE_ITEMS = 3;

function HealthPanel({ failing, passed }: { failing: CheckResult[]; passed: CheckResult[] }) {
  const { t } = useTranslation("cms");
  const allClear = failing.length === 0;
  const [showPassed, setShowPassed] = useState(false);

  return (
    <section aria-labelledby="health-title" className="flex min-w-0 flex-col overflow-hidden rounded-panel border border-border bg-card shadow-panel">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-col">
          <h2 id="health-title" className="font-display text-base font-semibold text-foreground">
            {t("overview.health.title")}
          </h2>
          <p className="text-xs text-muted-foreground">{t("overview.health.description")}</p>
        </div>
        <p className="flex items-center gap-3 text-xs text-muted-foreground" aria-live="polite">
          {!allClear && <span className="font-medium text-foreground">{t("overview.health.summary", { count: failing.length })}</span>}
          <span>{t("overview.health.passedCount", { count: passed.length })}</span>
        </p>
      </header>

      {allClear ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="grid size-11 place-items-center rounded-full border border-border bg-surface">
            <StatusDot variant="filled" size={10} showLabel={false} label={t("overview.health.severity.passed")} />
          </span>
          <p className="font-display text-base font-semibold text-foreground">{t("overview.health.allClearTitle")}</p>
          <p className="max-w-sm text-13 text-muted-foreground">{t("overview.health.allClearDescription")}</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {failing.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </ul>
      )}

      {passed.length > 0 && (
        <div className="border-t border-border">
          <button
            type="button"
            aria-expanded={showPassed}
            aria-controls="health-passed"
            onClick={() => setShowPassed((s) => !s)}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-start text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
          >
            <LuChevronDown className={cn("size-3.5 transition-transform", showPassed && "rotate-180")} aria-hidden />
            {showPassed ? t("overview.health.hidePassed") : t("overview.health.showPassed")}
            <span className="ms-auto font-mono tabular-nums">{passed.length}</span>
          </button>
          {showPassed && (
            <ul id="health-passed" className="flex flex-col gap-2 px-4 pb-4 pt-1 sm:px-5">
              {passed.map((c) => (
                <li key={c.id} className="flex items-center gap-2.5 text-13">
                  <StatusDot variant="filled" size={7} showLabel={false} label={t("overview.health.severity.passed")} />
                  <span className="text-muted-foreground">{t(`overview.checks.${c.key}.pass`, { count: c.items.length, ...c.values })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function CheckRow({ check }: { check: CheckResult }) {
  const { t } = useTranslation("cms");
  const [expanded, setExpanded] = useState(false);
  const values = { count: check.items.length, ...check.values };
  const title = t(`overview.checks.${check.key}.title`, values);
  const shown = expanded ? check.items : check.items.slice(0, VISIBLE_ITEMS);
  const hidden = check.items.length - shown.length;
  // Beside the text from sm up; under it on phones, where the column is narrow.
  const fix = (className: string) => (
    <Button variant="outline" size="sm" asChild className={className}>
      <Link to={check.fixTo} aria-label={t("overview.health.fixFor", { title })}>
        {t("overview.health.fix")}
        <LuArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden />
      </Link>
    </Button>
  );

  return (
    <li className="flex gap-3 px-4 py-4 sm:px-5">
      <span className="flex h-5 shrink-0 items-center">
        <StatusDot variant={DOT[check.severity]} showLabel={false} label={t(`overview.health.severity.${check.severity}`)} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-13 font-medium leading-5 text-foreground">{title}</h3>
          <p className="text-13 leading-relaxed text-muted-foreground">{t(`overview.checks.${check.key}.why`, values)}</p>
        </div>
        {check.items.length > 0 && (
          <ul className="flex flex-wrap items-center gap-1.5">
            {shown.map((item) => (
              <li key={item.id}>
                <ItemChip item={item} />
              </li>
            ))}
            {hidden > 0 && (
              <li>
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className="rounded-chip px-1.5 py-0.5 text-xs text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t("overview.health.more", { count: hidden })}
                </button>
              </li>
            )}
            {expanded && check.items.length > VISIBLE_ITEMS && (
              <li>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="rounded-chip px-1.5 py-0.5 text-xs text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t("overview.health.showLess")}
                </button>
              </li>
            )}
          </ul>
        )}
        {fix("mt-1 self-start sm:hidden")}
      </div>
      {fix("hidden shrink-0 self-start sm:inline-flex")}
    </li>
  );
}

function ItemChip({ item }: { item: AffectedItem }) {
  const { t, i18n } = useTranslation("cms");
  const sep = i18n.language === "ar" ? "، " : ", ";
  const label = item.label || t("overview.fields.profile");
  const fields = item.fields?.map((f) => t(`overview.fields.${f}`)).join(sep);
  return (
    <Link
      to={item.to}
      className="inline-flex max-w-[18rem] items-center gap-1.5 rounded-chip border border-border bg-surface-2/40 px-2 py-0.5 text-xs text-foreground outline-none transition-colors hover:border-border-strong hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="truncate">{label}</span>
      {fields && <span className="shrink-0 text-muted-foreground">· {fields}</span>}
    </Link>
  );
}

function HealthSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-panel border border-border bg-card" aria-busy>
      <div className="flex flex-col gap-2 border-b border-border px-5 py-3.5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-64 max-w-full" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex gap-3 border-b border-border px-5 py-4 last:border-0">
          <Skeleton className="mt-1 size-2 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-4/5" />
            <div className="flex gap-1.5">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20" />
            </div>
          </div>
          <Skeleton className="h-8 w-16 rounded-control" />
        </div>
      ))}
    </div>
  );
}

/* ── Side column ─────────────────────────────────────── */

function SideCard({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <h2 id={id} className="cms-label">
          {title}
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
      {children}
    </section>
  );
}

function QuickActions() {
  const { t } = useTranslation("cms");
  const actions: { key: string; label: string; icon: IconType; to: string; external?: boolean }[] = [
    { key: "project", label: t("overview.actions.newProject"), icon: LuFolderPlus, to: "/manage/projects/new" },
    { key: "experience", label: t("overview.actions.newExperience"), icon: LuPlus, to: "/manage/experience/new" },
    { key: "profile", label: t("overview.actions.editProfile"), icon: LuUserRound, to: "/manage/profile" },
    { key: "site", label: t("overview.actions.viewSite"), icon: LuArrowUpRight, to: "/", external: true },
  ];
  const rowClass =
    "flex items-center gap-3 px-3 py-2.5 text-13 font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
  const icon = (Icon: IconType, flip?: boolean) => (
    <span className="grid size-7 shrink-0 place-items-center rounded-control border border-border bg-surface-2/40 text-muted-foreground">
      <Icon className={cn("size-3.5", flip && "rtl:-scale-x-100")} aria-hidden />
    </span>
  );

  return (
    <SideCard id="quick-actions" title={t("overview.actions.title")}>
      <ul className="divide-y divide-border overflow-hidden rounded-panel border border-border bg-card shadow-panel">
        {actions.map((a) => (
          <li key={a.key}>
            {a.external ? (
              <a href={a.to} target="_blank" rel="noopener noreferrer" className={rowClass}>
                {icon(a.icon, true)}
                <span className="flex-1">{a.label}</span>
                <span className="sr-only">{t("common.shell.opensInNewTab")}</span>
              </a>
            ) : (
              <Link to={a.to} className={rowClass}>
                {icon(a.icon)}
                <span className="flex-1">{a.label}</span>
                <LuArrowRight className="size-3.5 text-muted-foreground rtl:-scale-x-100" aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </SideCard>
  );
}

/** "3 days ago" in the UI language, Gregorian. */
function useRelativeTime() {
  const { i18n } = useTranslation("cms");
  return useMemo(() => {
    const rtf = new Intl.RelativeTimeFormat(i18n.language === "ar" ? "ar" : "en", { numeric: "auto" });
    const steps: [Intl.RelativeTimeFormatUnit, number][] = [
      ["year", 365 * 24 * 3600],
      ["month", 30 * 24 * 3600],
      ["week", 7 * 24 * 3600],
      ["day", 24 * 3600],
      ["hour", 3600],
      ["minute", 60],
    ];
    return (iso: string) => {
      const diff = (new Date(iso).getTime() - Date.now()) / 1000;
      if (Number.isNaN(diff)) return "";
      for (const [unit, secs] of steps) if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
      return rtf.format(0, "minute");
    };
  }, [i18n.language]);
}

function RecentlyAdded({ data }: { data: HealthData | null }) {
  const { t, i18n } = useTranslation("cms");
  const ago = useRelativeTime();
  const ar = i18n.language === "ar";
  const items = useMemo(() => {
    if (!data) return null;
    const rows = [
      ...data.projects.map((p) => ({
        id: p.id,
        kind: "project" as const,
        label: (ar ? p.title_ar || p.title_en : p.title_en || p.title_ar) || p.slug,
        at: p.created_at,
        to: `/manage/projects/${p.id}`,
      })),
      ...data.experiences.map((e) => ({ id: e.id, kind: "experience" as const, label: e.company_name || e.slug, at: e.created_at, to: `/manage/experience/${e.id}` })),
    ].filter((r): r is typeof r & { at: string } => Boolean(r.at));
    return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  }, [data, ar]);

  return (
    <SideCard id="recent" title={t("overview.recent.title")}>
      <div className="overflow-hidden rounded-panel border border-border bg-card shadow-panel">
        {!items ? (
          <div className="flex flex-col gap-3 p-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-7 rounded-control" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-2.5 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 py-4 text-13 text-muted-foreground">{t("overview.recent.empty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((r) => {
              const Icon = r.kind === "project" ? LuFolderKanban : LuBriefcase;
              return (
                <li key={`${r.kind}:${r.id}`}>
                  <Link
                    to={r.to}
                    className="flex items-center gap-3 px-3 py-2.5 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-control border border-border bg-surface-2/40 text-muted-foreground">
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-13 font-medium text-foreground">{r.label}</span>
                      <span className="truncate text-2xs text-muted-foreground">
                        {t(`overview.recent.${r.kind}`)} · <time dateTime={r.at}>{ago(r.at)}</time>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SideCard>
  );
}
