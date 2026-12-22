import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuCheck, LuLayers, LuLoaderCircle, LuPlus, LuSearch, LuTriangleAlert, LuX } from "react-icons/lu";
import type { Skill } from "@/lib/supabase";
import { cn } from "@/manage/lib/cn";
import { EmptyState, Page, PageHeader, toastDelete, useConfirm, usePendingDeletes } from "@/manage/components";
import { useUnsavedChangesGuard } from "@/manage/form";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Skeleton } from "@/manage/ui/skeleton";
import { invalidateSkills, removeSkill } from "./api";
import { useSkillsData } from "./data";
import { LayersSheet, LAYER_SCOPE } from "./LayersSheet";
import { SkillBoard, type SaveState } from "./SkillBoard";
import { SkillSheet, type SkillSheetTarget } from "./SkillSheet";

export const SKILL_SCOPE = "skills";

type Filter = "all" | "unshipped" | "hidden";

export default function SkillsPage() {
  const { t } = useTranslation("cms");
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { skills: allSkills, groups: allGroups, usage, usageReady, isLoading, error, refetch } = useSkillsData();

  const pendingSkills = usePendingDeletes(SKILL_SCOPE);
  const pendingLayers = usePendingDeletes(LAYER_SCOPE);
  const skills = useMemo(() => allSkills.filter((s) => !pendingSkills.has(s.id)), [allSkills, pendingSkills]);
  const groups = useMemo(() => allGroups.filter((g) => !pendingLayers.has(String(g.id))), [allGroups, pendingLayers]);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sheet, setSheet] = useState<SkillSheetTarget | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  // One route guard for the page (react-router allows one blocker at a time).
  const [skillDirty, setSkillDirty] = useState(false);
  const [layerDirty, setLayerDirty] = useState(false);
  const guard = useUnsavedChangesGuard(skillDirty || layerDirty);
  const onSkillDirty = useCallback((d: boolean) => setSkillDirty(d), []);
  const onLayerDirty = useCallback((d: boolean) => setLayerDirty(d), []);

  const counts = useMemo(
    () => ({
      unshipped: usageReady ? skills.filter((s) => !usage.get(s.id)?.length).length : 0,
      hidden: skills.filter((s) => !s.is_visible).length,
    }),
    [skills, usage, usageReady],
  );

  const visibleIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && filter === "all") return null;
    return new Set(
      skills
        .filter((s) => {
          if (filter === "unshipped" && (!usageReady || usage.get(s.id)?.length)) return false;
          if (filter === "hidden" && s.is_visible) return false;
          if (!q) return true;
          return s.name.toLowerCase().includes(q) || (s.icon_key ?? "").toLowerCase().includes(q);
        })
        .map((s) => s.id),
    );
  }, [skills, query, filter, usage, usageReady]);

  const requestDelete = async (skill: Skill) => {
    const linked = usage.get(skill.id)?.length ?? 0;
    const ok = await confirm({
      title: t("common.confirm.deleteTitle", { name: skill.name }),
      description: linked > 0 ? t("skills.delete.linked", { count: linked }) : t("common.confirm.deleteDescription"),
      destructive: true,
    });
    if (!ok) return;
    if (sheet?.mode === "edit" && sheet.skill.id === skill.id) {
      setSkillDirty(false);
      setSheet(null);
    }
    toastDelete({
      scope: SKILL_SCOPE,
      ids: [skill.id],
      message: t("common.delete.deleted", { name: skill.name }),
      errorMessage: t("common.delete.failed", { name: skill.name }),
      commit: () => removeSkill(skill.id),
      onCommitted: () => invalidateSkills(qc),
    });
  };

  const totalUses = useMemo(() => {
    let n = 0;
    for (const s of skills) n += usage.get(s.id)?.length ?? 0;
    return n;
  }, [skills, usage]);

  const filters: { id: Filter; label: string; count?: number }[] = [
    { id: "all", label: t("skills.filter.all"), count: skills.length },
    { id: "unshipped", label: t("skills.filter.unshipped"), count: usageReady ? counts.unshipped : undefined },
    { id: "hidden", label: t("skills.filter.hidden"), count: counts.hidden },
  ];
  const filtering = visibleIds !== null;
  const noMatches = filtering && visibleIds.size === 0;

  return (
    <Page>
      <PageHeader
        label={t("common.nav.groupContent")}
        title={t("skills.page.title")}
        description={t("skills.page.description")}
        meta={isLoading ? undefined : t("skills.page.meta", { count: skills.length, layers: groups.length })}
        actions={
          <>
            <Button variant="outline" onClick={() => setLayersOpen(true)} disabled={isLoading}>
              <LuLayers />
              {t("skills.page.layers")}
            </Button>
            <Button onClick={() => setSheet({ mode: "new", groupId: groups[0]?.id ?? null })} disabled={isLoading}>
              <LuPlus />
              {t("skills.page.new")}
            </Button>
          </>
        }
      />

      {error ? (
        <EmptyState
          icon={LuTriangleAlert}
          title={t("common.errors.loadFailed")}
          description={error instanceof Error ? error.message : undefined}
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              {t("common.actions.retry")}
            </Button>
          }
        />
      ) : isLoading ? (
        <BoardSkeleton />
      ) : skills.length === 0 && groups.length === 0 ? (
        <EmptyState
          icon={LuLayers}
          title={t("skills.empty.title")}
          description={t("skills.empty.description")}
          action={
            <Button onClick={() => setLayersOpen(true)}>
              <LuPlus />
              {t("skills.layers.new")}
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-72">
              <LuSearch className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("skills.filter.search")}
                aria-label={t("skills.filter.searchLabel")}
                className="h-8 pe-8 ps-8 [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("common.table.clearSearch")}
                  className="absolute end-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-chip text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <LuX className="size-3.5" />
                </button>
              )}
            </div>
            <div role="group" aria-label={t("skills.filter.label")} className="flex w-fit items-center gap-0.5 rounded-control border border-border bg-surface p-0.5">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-chip px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors",
                    "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    filter === f.id && "bg-selected text-foreground",
                  )}
                >
                  {f.label}
                  {f.count !== undefined && <span className="font-mono text-2xs tabular-nums opacity-70">{f.count}</span>}
                </button>
              ))}
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground sm:ms-auto" aria-live="polite">
              <SaveIndicator state={saveState} />
              {saveState === "idle" &&
                (filtering ? t("skills.board.dragDisabled") : usageReady ? t("skills.board.summary", { count: totalUses }) : t("skills.board.dragHint"))}
            </p>
          </div>

          {noMatches ? (
            <EmptyState
              icon={LuSearch}
              title={t("common.table.noResults")}
              description={query.trim() ? t("common.table.noResultsFor", { query: query.trim() }) : t("skills.filter.noneInFilter")}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  {t("skills.filter.reset")}
                </Button>
              }
            />
          ) : (
            <SkillBoard
              skills={skills}
              groups={groups}
              usage={usage}
              usageReady={usageReady}
              visibleIds={visibleIds}
              onEdit={(skill) => setSheet({ mode: "edit", skill })}
              onAdd={(groupId) => setSheet({ mode: "new", groupId })}
              onDelete={(skill) => void requestDelete(skill)}
              onSaveState={setSaveState}
            />
          )}
        </>
      )}

      <SkillSheet
        target={sheet}
        onClose={() => setSheet(null)}
        skills={skills}
        groups={groups}
        usage={usage}
        usageReady={usageReady}
        onDelete={(skill) => void requestDelete(skill)}
        onDirtyChange={onSkillDirty}
      />
      <LayersSheet open={layersOpen} onOpenChange={setLayersOpen} groups={groups} skills={skills} onDirtyChange={onLayerDirty} />
      {guard.dialog}
    </Page>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const { t } = useTranslation("cms");
  if (state === "saving")
    return (
      <span className="inline-flex items-center gap-1.5 text-foreground">
        <LuLoaderCircle className="size-3.5 animate-spin" aria-hidden />
        {t("skills.board.saving")}
      </span>
    );
  if (state === "saved")
    return (
      <span className="inline-flex items-center gap-1.5 text-foreground">
        <LuCheck className="size-3.5" aria-hidden />
        {t("skills.board.saved")}
      </span>
    );
  if (state === "error")
    return (
      <span className="inline-flex items-center gap-1.5 text-destructive">
        <LuTriangleAlert className="size-3.5" aria-hidden />
        {t("skills.board.reverted")}
      </span>
    );
  return null;
}

function BoardSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <Skeleton className="h-5 w-40" />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, j) => (
              <Skeleton key={j} className="h-[3.25rem] rounded-control" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
