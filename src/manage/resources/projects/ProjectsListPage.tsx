import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  LuArrowUpDown,
  LuCircleAlert,
  LuExternalLink,
  LuFolderKanban,
  LuGithub,
  LuLink,
  LuPencil,
  LuPlus,
  LuStar,
  LuStarOff,
  LuTrash2,
  LuX,
} from "react-icons/lu";
import type { Project } from "@/lib/supabase";
import SkillChips from "@/components/projects/SkillChips";
import {
  DataTable,
  EmptyState,
  Page,
  PageHeader,
  StatusDot,
  toast,
  toastDelete,
  useConfirm,
  usePendingDeletes,
  type ColumnDef,
} from "@/manage/components";
import { Badge } from "@/manage/ui/badge";
import { Button } from "@/manage/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/manage/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/manage/ui/select";
import { Hint } from "@/manage/ui/tooltip";
import { deleteProjects, invalidateProjects, useCategoriesQuery, useProjectsQuery, useSetFeatured } from "./api";
import { categoryName, completeness, formatDate, projectTitle, publicPath } from "./model";
import { ProjectThumb } from "./ProjectThumb";
import { ReorderPanel } from "./ReorderPanel";

type FeaturedFilter = "all" | "featured" | "regular";
const ALL = "all";
const NONE = "none";

export default function ProjectsListPage() {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const projects = useProjectsQuery();
  const categories = useCategoriesQuery();
  const setFeatured = useSetFeatured();
  const [mode, setMode] = useState<"table" | "reorder">("table");
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL);
  const [featuredFilter, setFeaturedFilter] = useState<FeaturedFilter>("all");

  const all = projects.data;
  const pendingDeletes = usePendingDeletes("projects");
  const live = useMemo(() => all?.filter((p) => !pendingDeletes.has(p.id)), [all, pendingDeletes]);
  const total = live?.length ?? 0;
  const featuredCount = live?.filter((p) => p.is_featured).length ?? 0;
  /** Position in the site's order (the list arrives sorted by sort_order). */
  const position = useMemo(() => new Map((all ?? []).map((p, i) => [p.id, i])), [all]);
  const filtersActive = categoryFilter !== ALL || featuredFilter !== "all";

  const rows = useMemo(() => {
    if (!all) return undefined;
    return all.filter((p) => {
      if (categoryFilter === NONE && p.category_id != null) return false;
      if (categoryFilter !== ALL && categoryFilter !== NONE && String(p.category_id) !== categoryFilter) return false;
      if (featuredFilter === "featured" && !p.is_featured) return false;
      if (featuredFilter === "regular" && p.is_featured) return false;
      return true;
    });
  }, [all, categoryFilter, featuredFilter]);

  const resetFilters = () => {
    setCategoryFilter(ALL);
    setFeaturedFilter("all");
  };

  /* ── Actions ─────────────────────────────────────────── */

  const toggleFeatured = useCallback(
    (targets: Project[], next: boolean) => {
      const ids = targets.map((p) => p.id);
      setFeatured.mutate(
        { ids, next },
        {
          onSuccess: () => {
            const name = targets.length === 1 ? projectTitle(targets[0], lang) : "";
            toast.success(
              targets.length === 1
                ? t(next ? "projects.list.featuredOn" : "projects.list.featuredOff", { name })
                : t(next ? "projects.list.featuredManyOn" : "projects.list.featuredManyOff", { count: targets.length }),
            );
          },
          onError: (err) => toast.error(t("projects.list.featuredFailed"), { description: err.message }),
        },
      );
    },
    [setFeatured, t, lang],
  );

  const remove = useCallback(
    (targets: Project[]) => {
      const ids = targets.map((p) => p.id);
      toastDelete({
        scope: "projects",
        ids,
        message:
          targets.length === 1
            ? t("common.delete.deleted", { name: projectTitle(targets[0], lang) })
            : t("common.delete.deletedMany", { count: targets.length }),
        errorMessage: targets.length === 1 ? t("common.delete.failed", { name: projectTitle(targets[0], lang) }) : undefined,
        commit: () => deleteProjects(ids),
        onCommitted: () => invalidateProjects(qc),
      });
    },
    [qc, t, lang],
  );

  const copyLink = useCallback(
    async (p: Project) => {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}${publicPath(p.slug)}`);
        toast.success(t("projects.list.linkCopied"), { description: publicPath(p.slug) });
      } catch {
        toast.error(t("projects.list.copyFailed"));
      }
    },
    [t],
  );

  /* ── Columns ─────────────────────────────────────────── */

  const columns = useMemo<ColumnDef<Project>[]>(
    () => [
      {
        id: "position",
        accessorFn: (p) => position.get(p.id) ?? 0,
        header: t("projects.list.columns.position"),
        enableGlobalFilter: false,
        meta: { className: "hidden w-16 sm:table-cell font-mono text-xs tabular-nums text-muted-foreground" },
        cell: ({ getValue }) => String((getValue() as number) + 1).padStart(2, "0"),
      },
      {
        id: "title",
        accessorFn: (p) => projectTitle(p, lang),
        header: t("projects.list.columns.title"),
        cell: ({ row }) => {
          const p = row.original;
          const done = completeness(p);
          const title = projectTitle(p, lang);
          return (
            <div className="flex min-w-0 items-center gap-3">
              <ProjectThumb src={p.image_url} label={t("projects.list.noCover")} className="hidden sm:grid" />
              <div className="flex min-w-0 max-w-[11rem] flex-col gap-0.5 sm:max-w-[16rem] 2xl:max-w-[19rem]">
                <span className="truncate font-medium text-foreground">{title}</span>
                <span className="flex min-w-0 items-center gap-2.5">
                  <bdi dir="ltr" className="min-w-0 truncate font-mono text-2xs text-muted-foreground">
                    {publicPath(p.slug)}
                  </bdi>
                  <span className="flex shrink-0 items-center gap-1.5" role="group" aria-label={t("projects.list.completeness")}>
                    {(["en", "ar"] as const).map((l) => {
                      const langName = t(`common.form.bilingual.${l}`);
                      const label = t(done[l] ? "projects.list.langComplete" : "projects.list.langMissing", { lang: langName });
                      return (
                        <Hint key={l} label={label}>
                          <span className="inline-flex items-center gap-1 font-mono text-2xs uppercase text-muted-foreground">
                            <StatusDot variant={done[l] ? "filled" : "ring"} size={6} showLabel={false} label={label} />
                            <span aria-hidden>{l}</span>
                          </span>
                        </Hint>
                      );
                    })}
                  </span>
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: "category",
        accessorFn: (p) => categoryName(p.category, lang),
        header: t("projects.list.columns.category"),
        meta: { className: "hidden md:table-cell" },
        cell: ({ getValue }) => {
          const name = getValue() as string;
          return name ? <Badge variant="outline">{name}</Badge> : <span className="text-xs text-muted-foreground">{t("projects.list.noCategory")}</span>;
        },
      },
      {
        id: "skills",
        accessorFn: (p) => p.skills.length,
        header: t("projects.list.columns.skills"),
        enableGlobalFilter: false,
        meta: { className: "hidden lg:table-cell" },
        cell: ({ row }) => {
          const skills = row.original.skills;
          if (skills.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
          return (
            <span className="flex items-center" title={skills.map((s) => s.name).join(", ")}>
              <span aria-hidden>
                <SkillChips skills={skills} max={4} size={22} />
              </span>
              <span className="sr-only">{t("projects.list.skillsCount", { count: skills.length })}</span>
            </span>
          );
        },
      },
      {
        id: "featured",
        accessorFn: (p) => (p.is_featured ? 1 : 0),
        header: t("projects.list.columns.featured"),
        enableGlobalFilter: false,
        sortDescFirst: true,
        cell: ({ row }) =>
          row.original.is_featured ? (
            <Badge variant="solid">
              <LuStar aria-hidden />
              <span className="sr-only sm:not-sr-only">{t("common.status.featured")}</span>
            </Badge>
          ) : (
            <span className="text-xs text-muted-foreground" aria-label={t("projects.list.filters.notFeatured")}>
              —
            </span>
          ),
      },
      {
        id: "links",
        header: t("projects.list.columns.links"),
        enableSorting: false,
        enableGlobalFilter: false,
        meta: { className: "hidden md:table-cell" },
        cell: ({ row }) => {
          const p = row.original;
          const title = projectTitle(p, lang);
          if (!p.live_url && !p.github_url) return <span className="text-xs text-muted-foreground">{t("projects.list.noLinks")}</span>;
          return (
            <span className="flex items-center gap-0.5">
              {p.live_url && (
                <Hint label={p.live_url.replace(/^https?:\/\//, "")}>
                  <Button asChild variant="ghost" size="icon-xs">
                    <a href={p.live_url} target="_blank" rel="noopener noreferrer" aria-label={`${t("projects.list.liveSite", { title })} ${t("common.shell.opensInNewTab")}`}>
                      <LuExternalLink />
                    </a>
                  </Button>
                </Hint>
              )}
              {p.github_url && (
                <Hint label={p.github_url.replace(/^https?:\/\/(www\.)?/, "")}>
                  <Button asChild variant="ghost" size="icon-xs">
                    <a href={p.github_url} target="_blank" rel="noopener noreferrer" aria-label={`${t("projects.list.repo", { title })} ${t("common.shell.opensInNewTab")}`}>
                      <LuGithub />
                    </a>
                  </Button>
                </Hint>
              )}
            </span>
          );
        },
      },
      {
        id: "added",
        accessorFn: (p) => p.created_at ?? "",
        header: t("projects.list.columns.added"),
        enableGlobalFilter: false,
        sortDescFirst: true,
        meta: { className: "hidden xl:table-cell whitespace-nowrap text-xs text-muted-foreground", align: "end" },
        cell: ({ row }) => formatDate(row.original.created_at, lang),
      },
    ],
    [t, lang, position],
  );

  const searchFn = useCallback(
    (p: Project, query: string) => {
      const q = query.trim().toLocaleLowerCase();
      if (!q) return true;
      const hay = [
        p.title_en,
        p.title_ar,
        p.slug,
        p.category?.name_en,
        p.category?.name_ar,
        p.associated_work?.company_name,
        ...p.skills.map((s) => s.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      return hay.includes(q);
    },
    [],
  );

  const rowActions = useCallback(
    (p: Project) => (
      <>
        <DropdownMenuItem onSelect={() => navigate(p.id)}>
          <LuPencil />
          {t("projects.list.actions.edit")}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={publicPath(p.slug)} target="_blank" rel="noopener noreferrer">
            <LuExternalLink />
            {t("projects.list.actions.view")}
            <span className="sr-only"> {t("common.shell.opensInNewTab")}</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copyLink(p)}>
          <LuLink />
          {t("projects.list.actions.copyLink")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => toggleFeatured([p], !p.is_featured)}>
          {p.is_featured ? <LuStarOff /> : <LuStar />}
          {t(p.is_featured ? "projects.list.actions.unfeature" : "projects.list.actions.feature")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => remove([p])}>
          <LuTrash2 />
          {t("projects.list.actions.delete")}
        </DropdownMenuItem>
      </>
    ),
    [navigate, t, copyLink, toggleFeatured, remove],
  );

  const bulkActions = useCallback(
    (selected: Project[], clear: () => void) => {
      const anyRegular = selected.some((p) => !p.is_featured);
      const anyFeatured = selected.some((p) => p.is_featured);
      return (
        <>
          <Button variant="outline" size="sm" disabled={!anyRegular} onClick={() => {
              toggleFeatured(selected.filter((p) => !p.is_featured), true);
              clear();
            }}>
            <LuStar />
            {t("projects.list.actions.feature")}
          </Button>
          <Button variant="outline" size="sm" disabled={!anyFeatured} onClick={() => {
              toggleFeatured(selected.filter((p) => p.is_featured), false);
              clear();
            }}>
            <LuStarOff />
            {t("projects.list.actions.unfeature")}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={async () => {
              const ok = await confirm({
                title: t("projects.list.bulkDeleteTitle", { count: selected.length }),
                description: t("projects.list.bulkDeleteDescription"),
                destructive: true,
              });
              if (!ok) return;
              remove(selected);
              clear();
            }}
          >
            <LuTrash2 />
            {t("projects.list.actions.delete")}
          </Button>
        </>
      );
    },
    [toggleFeatured, confirm, remove, t],
  );

  /* ── Render ──────────────────────────────────────────── */

  const meta = all
    ? `${t("projects.list.meta", { count: total })}${featuredCount ? ` · ${t("projects.list.metaFeatured", { count: featuredCount })}` : ""}`
    : undefined;

  const newButton = (
    <Button asChild>
      <Link to="new">
        <LuPlus />
        {t("projects.list.new")}
      </Link>
    </Button>
  );

  if (mode === "reorder" && live) {
    return <ReorderPanel projects={live} meta={meta} onDone={() => setMode("table")} />;
  }

  return (
    <Page>
      <PageHeader
        label={t("common.nav.groupContent")}
        title={t("projects.list.title")}
        description={t("projects.list.description")}
        meta={meta}
        actions={
          <>
            {total > 1 && (
              <Button variant="outline" onClick={() => setMode("reorder")}>
                <LuArrowUpDown />
                {t("projects.list.reorder")}
              </Button>
            )}
            {newButton}
          </>
        }
      />

      {projects.isError ? (
        <EmptyState
          icon={LuCircleAlert}
          title={t("projects.list.loadFailed")}
          description={projects.error.message}
          action={
            <Button variant="outline" onClick={() => void projects.refetch()}>
              {t("common.actions.retry")}
            </Button>
          }
        />
      ) : (
        <DataTable
          label={t("projects.list.tableLabel")}
          data={rows}
          columns={columns}
          getRowId={(p) => p.id}
          isLoading={projects.isLoading}
          deleteScope="projects"
          initialSorting={[{ id: "position", desc: false }]}
          searchPlaceholder={t("projects.list.search")}
          searchFn={searchFn}
          onRowOpen={(p) => navigate(p.id)}
          rowActions={rowActions}
          bulkActions={bulkActions}
          toolbar={
            <>
              <Select value={categoryFilter} onValueChange={setCategoryFilter} disabled={projects.isLoading}>
                <SelectTrigger className="h-8 w-auto min-w-[9.5rem] text-13" aria-label={t("projects.list.filters.category")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t("projects.list.filters.allCategories")}</SelectItem>
                  <SelectSeparator />
                  {(categories.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {categoryName(c, lang)}
                    </SelectItem>
                  ))}
                  <SelectItem value={NONE}>{t("projects.list.filters.uncategorised")}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={featuredFilter} onValueChange={(v) => setFeaturedFilter(v as FeaturedFilter)} disabled={projects.isLoading}>
                <SelectTrigger className="h-8 w-auto min-w-[9.5rem] text-13" aria-label={t("projects.list.filters.featured")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("projects.list.filters.allProjects")}</SelectItem>
                  <SelectItem value="featured">{t("projects.list.filters.onlyFeatured")}</SelectItem>
                  <SelectItem value="regular">{t("projects.list.filters.notFeatured")}</SelectItem>
                </SelectContent>
              </Select>
              {filtersActive && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <LuX />
                  {t("projects.list.filters.reset")}
                </Button>
              )}
            </>
          }
          emptyState={
            filtersActive ? (
              <EmptyState
                title={t("projects.list.filters.noMatch")}
                action={
                  <Button variant="outline" onClick={resetFilters}>
                    {t("projects.list.filters.reset")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={LuFolderKanban}
                title={t("projects.list.empty.title")}
                description={t("projects.list.empty.description")}
                action={newButton}
              />
            )
          }
        />
      )}
    </Page>
  );
}
