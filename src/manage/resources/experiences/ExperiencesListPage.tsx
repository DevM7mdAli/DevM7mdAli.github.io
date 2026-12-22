import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  LuArrowDownWideNarrow,
  LuArrowUpNarrowWide,
  LuBriefcase,
  LuCircleAlert,
  LuCopyPlus,
  LuEllipsis,
  LuExternalLink,
  LuPencil,
  LuPlus,
  LuRotateCcw,
  LuSearch,
  LuTrash2,
  LuX,
} from "react-icons/lu";
import { deleteExperience, type Experience } from "@/lib/supabase";
import CompanyLogo from "@/components/Experience/CompanyLogo";
import { EmptyState, Page, PageHeader, StatusDot, toastDelete, useConfirm, usePendingDeletes } from "@/manage/components";
import { cn } from "@/manage/lib/cn";
import { Button } from "@/manage/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/manage/ui/dropdown-menu";
import { Input } from "@/manage/ui/input";
import { Kbd, KbdGroup } from "@/manage/ui/kbd";
import { Skeleton } from "@/manage/ui/skeleton";
import { Hint } from "@/manage/ui/tooltip";
import {
  SCOPE,
  compareByStart,
  displayName,
  formatDuration,
  formatMonth,
  invalidateExperienceQueries,
  languageComplete,
  monthsBetween,
  roleOf,
  useAdminExperiences,
  useLinkedProjectCounts,
} from "./model";

const BASE = "/manage/experience";

/**
 * /manage/experience: the career timeline as an editable list. Same order as
 * the site (start date, newest first; the table has no manual sort column),
 * drawn on the landing's commit line: a filled dot for a current role, a
 * ring for past ones. Rows are links (Enter opens), ↑/↓ moves between them,
 * and each has an actions menu.
 */
export default function ExperiencesListPage() {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language === "ar" ? "ar" : "en";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminExperiences();
  const { counts } = useLinkedProjectCounts();
  const pending = usePendingDeletes(SCOPE);
  const [query, setQuery] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const refocus = useRef<number | null>(null);

  const all = useMemo(() => (data ?? []).filter((e) => !pending.has(e.id)).sort(compareByStart), [data, pending]);
  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const ordered = oldestFirst ? [...all].reverse() : all;
    if (!q) return ordered;
    return ordered.filter((e) =>
      [e.company_name, e.role_en, e.role_ar, e.location_en, e.location_ar, e.description_en, e.description_ar, e.slug]
        .filter(Boolean)
        .some((v) => String(v).toLocaleLowerCase().includes(q)),
    );
  }, [all, query, oldestFirst]);

  // After a delete hides a row, keep keyboard focus in the list.
  useEffect(() => {
    const at = refocus.current;
    if (at === null) return;
    refocus.current = null;
    const id = window.setTimeout(() => {
      const links = listRef.current?.querySelectorAll<HTMLElement>("[data-row-link]");
      if (!links || links.length === 0) return;
      links[Math.min(at, links.length - 1)]?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [rows]);

  const remove = async (exp: Experience, index: number) => {
    const name = displayName(t, exp, lang);
    const linked = counts.get(exp.id) ?? 0;
    if (linked > 0) {
      const ok = await confirm({
        title: t("experiences.delete.title", { name }),
        description: `${t("experiences.delete.linked", { count: linked })} ${t("experiences.delete.description")}`,
        confirmLabel: t("common.actions.delete"),
        destructive: true,
      });
      if (!ok) return;
    }
    refocus.current = index;
    toastDelete({
      scope: SCOPE,
      ids: [exp.id],
      message: t("common.delete.deleted", { name }),
      errorMessage: t("common.delete.failed", { name }),
      commit: () => deleteExperience(exp.id),
      onCommitted: () => invalidateExperienceQueries(queryClient),
    });
  };

  const onRowKey = (e: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    const links = listRef.current?.querySelectorAll<HTMLElement>("[data-row-link]");
    if (!links) return;
    const go = (i: number) => {
      e.preventDefault();
      links[Math.max(0, Math.min(links.length - 1, i))]?.focus();
    };
    if (e.key === "ArrowDown") go(index + 1);
    else if (e.key === "ArrowUp") go(index - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(links.length - 1);
  };

  const newButton = (
    <Button asChild>
      <Link to={`${BASE}/new`}>
        <LuPlus />
        {t("experiences.list.new")}
      </Link>
    </Button>
  );

  const first = all[all.length - 1];
  const span =
    first && all[0]
      ? `${formatMonth(first.start_date, lang)} — ${all.some((e) => e.is_current) ? t("experiences.present") : formatMonth(all[0].end_date ?? all[0].start_date, lang)}`
      : "";

  return (
    <Page>
      <PageHeader
        label={t("common.nav.groupContent")}
        title={t("experiences.list.title")}
        description={t("experiences.list.description")}
        meta={data ? t("experiences.list.meta", { count: all.length }) : undefined}
        actions={newButton}
      />

      {isError ? (
        <EmptyState
          icon={LuCircleAlert}
          title={t("experiences.list.loadFailed")}
          description={<span className="font-mono text-xs">{error instanceof Error ? error.message : null}</span>}
          action={
            <Button variant="outline" onClick={() => refetch()} pending={isFetching}>
              <LuRotateCcw />
              {t("common.actions.retry")}
            </Button>
          }
        />
      ) : !isLoading && all.length === 0 ? (
        <EmptyState
          icon={LuBriefcase}
          title={t("experiences.list.empty.title")}
          description={t("experiences.list.empty.description")}
          action={
            <Button asChild>
              <Link to={`${BASE}/new`}>
                <LuPlus />
                {t("experiences.list.empty.action")}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <LuSearch className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    listRef.current?.querySelector<HTMLElement>("[data-row-link]")?.focus();
                  } else if (e.key === "Escape" && query) {
                    e.preventDefault();
                    setQuery("");
                  }
                }}
                placeholder={t("experiences.list.searchPlaceholder")}
                aria-label={t("experiences.list.searchLabel")}
                className="h-8 pe-8 ps-8 [&::-webkit-search-cancel-button]:hidden"
                disabled={isLoading}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("common.table.clearSearch")}
                  className="absolute end-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-chip text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <LuX className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            <div className="ms-auto flex items-center gap-2">
              <Hint label={t("experiences.list.orderHint")}>
                <Button variant="outline" size="sm" onClick={() => setOldestFirst((v) => !v)} disabled={isLoading} aria-pressed={oldestFirst}>
                  {oldestFirst ? <LuArrowUpNarrowWide /> : <LuArrowDownWideNarrow />}
                  {oldestFirst ? t("experiences.list.oldestFirst") : t("experiences.list.newestFirst")}
                </Button>
              </Hint>
            </div>
          </div>

          <div className="overflow-hidden rounded-panel border border-border bg-card shadow-panel">
            {isLoading ? (
              <ul aria-busy className="divide-y divide-border">
                {Array.from({ length: 4 }, (_, i) => (
                  <li key={i} className="flex items-center gap-3 px-3 py-3.5 sm:px-4" aria-hidden>
                    <Skeleton className="size-2 rounded-full" />
                    <Skeleton className="size-9 rounded-control" />
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton className="h-3.5 w-48 max-w-full" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                    <Skeleton className="hidden h-3 w-32 sm:block" />
                  </li>
                ))}
              </ul>
            ) : rows.length === 0 ? (
              <div className="flex h-32 items-center justify-center gap-2 px-4 text-center text-13 text-muted-foreground">
                <span>{t("experiences.list.noResults", { query: query.trim() })}</span>
                <Button variant="link" size="sm" onClick={() => setQuery("")}>
                  {t("common.table.clearSearch")}
                </Button>
              </div>
            ) : (
              <ol ref={listRef} aria-label={t("experiences.list.label")}>
                {rows.map((exp, i) => (
                  <Row
                    key={exp.id}
                    exp={exp}
                    lang={lang}
                    projects={counts.get(exp.id) ?? 0}
                    isFirst={i === 0}
                    isLast={i === rows.length - 1}
                    onKeyDown={(e) => onRowKey(e, i)}
                    onEdit={() => navigate(`${BASE}/${exp.id}`)}
                    onNewAtCompany={() => navigate(`${BASE}/new`, { state: { fromId: exp.id } })}
                    onDelete={() => void remove(exp, i)}
                  />
                ))}
              </ol>
            )}
            {!isLoading && all.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-3 py-2 text-xs text-muted-foreground sm:px-4">
                <span>
                  {t("experiences.list.count", { count: rows.length })}
                  {span && !query && (
                    <>
                      <span aria-hidden> · </span>
                      <bdi className="font-mono">{span}</bdi>
                    </>
                  )}
                </span>
                <span className="hidden items-center gap-3 sm:flex" aria-hidden>
                  <span className="inline-flex items-center gap-1.5">
                    <KbdGroup>
                      <Kbd>↑</Kbd>
                      <Kbd>↓</Kbd>
                    </KbdGroup>
                    {t("experiences.list.keyboardHint")}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Kbd>↵</Kbd>
                    {t("experiences.list.keyboardOpen")}
                  </span>
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}

type RowProps = {
  exp: Experience;
  lang: "en" | "ar";
  projects: number;
  isFirst: boolean;
  isLast: boolean;
  onKeyDown: (e: KeyboardEvent<HTMLAnchorElement>) => void;
  onEdit: () => void;
  onNewAtCompany: () => void;
  onDelete: () => void;
};

function Row({ exp, lang, projects, isFirst, isLast, onKeyDown, onEdit, onNewAtCompany, onDelete }: RowProps) {
  const { t } = useTranslation("cms");
  const role = roleOf(exp, lang) || t("experiences.untitled");
  const location = (lang === "ar" ? exp.location_ar || exp.location_en : exp.location_en || exp.location_ar) || "";
  const start = formatMonth(exp.start_date, lang);
  const end = exp.end_date && !exp.is_current ? formatMonth(exp.end_date, lang) : "";
  const duration = formatDuration(t, monthsBetween(exp.start_date, exp.is_current ? null : exp.end_date));
  const status = exp.is_current ? t("experiences.current") : t("experiences.past");

  const period = (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span>{start}</span>
      <span aria-hidden>—</span>
      <span className="sr-only">–</span>
      {exp.is_current ? (
        <StatusDot variant="filled" size={6} label={t("experiences.present")} className="gap-1.5 text-xs" />
      ) : (
        <span>{end || "…"}</span>
      )}
    </span>
  );

  return (
    <li className="group/row relative flex items-center gap-3 border-b border-border pe-2 ps-3 transition-colors last:border-b-0 hover:bg-accent has-[[data-row-link]:focus-visible]:bg-accent sm:ps-4">
      {/* The commit line: one segment per row, joined across rows. */}
      <span aria-hidden className="relative flex w-3 shrink-0 self-stretch items-center justify-center">
        <span
          className={cn(
            "absolute start-1/2 w-px -translate-x-1/2 bg-border-strong rtl:translate-x-1/2",
            isFirst ? "top-1/2" : "top-0",
            isLast ? "bottom-1/2" : "bottom-0",
            isFirst && isLast && "hidden",
          )}
        />
        <span className="cms-dot relative bg-card" data-variant={exp.is_current ? "filled" : undefined} style={{ ["--dot-size" as string]: "9px" }} />
      </span>

      <span className="py-3">
        <CompanyLogo name={exp.company_name || "?"} logo_url={exp.company_logo_url} size={36} />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-3">
        <Link
          to={exp.id}
          data-row-link=""
          onKeyDown={onKeyDown}
          aria-label={`${role}, ${exp.company_name}, ${status}`}
          className="truncate text-13 font-medium text-foreground outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-chip focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          {role}
        </Link>
        <span className="truncate text-xs text-muted-foreground">
          <bdi>{exp.company_name}</bdi>
          {location && <span className="hidden md:inline lg:hidden"> · {location}</span>}
        </span>
        {/* Phones: the dates fold under the company. */}
        <span className="font-mono text-2xs text-muted-foreground sm:hidden">{period}</span>
      </div>

      <div className="hidden w-48 shrink-0 flex-col gap-0.5 font-mono text-xs text-foreground sm:flex">
        {period}
        {duration && <span className="text-2xs text-muted-foreground">{duration}</span>}
      </div>

      <div className="hidden w-44 shrink-0 truncate text-xs text-muted-foreground lg:block" title={location || undefined}>{location || <span aria-hidden>—</span>}</div>

      <div className="hidden w-20 shrink-0 text-xs text-muted-foreground xl:block">
        {projects > 0 ? t("experiences.list.projects", { count: projects }) : <span aria-hidden>—</span>}
      </div>

      <LangStatus exp={exp} className="hidden md:flex" />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" className="relative z-[1]" aria-label={`${t("common.table.rowActions")}: ${role}, ${exp.company_name}`}>
            <LuEllipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[13rem]">
          <DropdownMenuItem onSelect={onEdit}>
            <LuPencil />
            {t("experiences.actions.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/experience/${exp.slug}`} target="_blank" rel="noreferrer">
              <LuExternalLink className="rtl:-scale-x-100" />
              {t("experiences.actions.viewOnSite")}
              <span className="sr-only"> {t("common.shell.opensInNewTab")}</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onNewAtCompany}>
            <LuCopyPlus />
            {t("experiences.actions.newAtCompany")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={onDelete}>
            <LuTrash2 />
            {t("experiences.actions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** EN / AR codes with a completeness dot each. */
function LangStatus({ exp, className }: { exp: Experience; className?: string }) {
  const { t } = useTranslation("cms");
  return (
    <span className={cn("w-[4.5rem] shrink-0 items-center gap-2.5", className)} role="group" aria-label={t("experiences.langs.label")}>
      {(["en", "ar"] as const).map((l) => {
        const ok = languageComplete(exp, l);
        return (
          <span key={l} className={cn("inline-flex items-center gap-1 font-mono text-2xs uppercase", ok ? "text-foreground" : "text-muted-foreground")}>
            <StatusDot
              variant={ok ? "filled" : "ring"}
              size={6}
              showLabel={false}
              label={t("experiences.langs.status", {
                lang: t(`common.form.bilingual.${l}`),
                state: t(ok ? "experiences.langs.complete" : "experiences.langs.incomplete"),
              })}
            />
            <span aria-hidden>{l}</span>
          </span>
        );
      })}
    </span>
  );
}
