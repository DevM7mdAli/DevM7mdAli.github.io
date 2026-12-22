import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { move } from "@dnd-kit/helpers";
import { LuCheck, LuChevronDown, LuChevronUp, LuGripVertical, LuStar } from "react-icons/lu";
import type { Project } from "@/lib/supabase";
import { Page, PageHeader, toast, useConfirm } from "@/manage/components";
import { SaveBar, useUnsavedChangesGuard } from "@/manage/form";
import { cn } from "@/manage/lib/cn";
import { Badge } from "@/manage/ui/badge";
import { Button } from "@/manage/ui/button";
import { Hint } from "@/manage/ui/tooltip";
import { useReorderProjects } from "./api";
import { projectTitle, publicPath } from "./model";
import { ProjectThumb } from "./ProjectThumb";

type Props = {
  projects: Project[];
  meta?: string;
  onDone: () => void;
};

const sameOrder = (a: Project[], b: Project[]) => a.length === b.length && a.every((p, i) => p.id === b[i].id);

/**
 * Reorder mode. The whole list, never a filtered subset: writing positions
 * 0..N for a subset would renumber straight over the hidden rows. Changes
 * are local until "Save order" sends the complete id list in one RPC
 * (reorder_projects), so a half-finished drag can always be discarded.
 * Pointer: drag the handle. Keyboard: the ↑/↓ buttons on each row (or the
 * handle: Space to lift, arrows to move, Space to drop, Escape to cancel).
 */
export function ReorderPanel({ projects, meta, onDone }: Props) {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language;
  const confirm = useConfirm();
  const reorder = useReorderProjects();
  const [baseline, setBaseline] = useState(projects);
  const [order, setOrder] = useState(projects);
  const [announcement, setAnnouncement] = useState("");
  const focusAfterMove = useRef<{ id: string; dir: "up" | "down" } | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const dirty = !sameOrder(order, baseline);
  const guard = useUnsavedChangesGuard(dirty);

  // Pick up refetches (another tab, a featured toggle) while nothing is moved.
  useEffect(() => {
    if (dirty) return;
    setBaseline(projects);
    setOrder(projects);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects]);

  const announceAt = (list: Project[], id: string) => {
    const i = list.findIndex((p) => p.id === id);
    if (i < 0) return;
    setAnnouncement(t("projects.reorder.moved", { title: projectTitle(list[i], lang), position: i + 1, total: list.length }));
  };

  const step = (id: string, dir: "up" | "down") => {
    setOrder((prev) => {
      const i = prev.findIndex((p) => p.id === id);
      const j = dir === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      announceAt(next, id);
      return next;
    });
    focusAfterMove.current = { id, dir };
  };

  // Keep focus on the button that was pressed as its row moves; at either
  // end of the list that button disables, so hand focus to its sibling.
  useLayoutEffect(() => {
    const target = focusAfterMove.current;
    if (!target || !listRef.current) return;
    focusAfterMove.current = null;
    const row = listRef.current.querySelector<HTMLElement>(`[data-reorder-id="${target.id}"]`);
    const same = row?.querySelector<HTMLButtonElement>(`[data-move="${target.dir}"]`);
    const other = row?.querySelector<HTMLButtonElement>(`[data-move="${target.dir === "up" ? "down" : "up"}"]`);
    (same && !same.disabled ? same : other)?.focus();
  }, [order]);

  const save = () => {
    const ids = order.map((p) => p.id);
    reorder.mutate(ids, {
      onSuccess: () => {
        setBaseline(order);
        toast.success(t("projects.reorder.saved"));
      },
      onError: (err) => toast.error(t("projects.reorder.failed"), { description: err.message }),
    });
  };

  const done = async () => {
    if (dirty) {
      const ok = await confirm({
        title: t("projects.reorder.discardTitle"),
        description: t("projects.reorder.discardDescription"),
        confirmLabel: t("projects.reorder.discard"),
        destructive: true,
      });
      if (!ok) return;
    }
    onDone();
  };

  const featuredRank = useMemo(() => {
    const m = new Map<string, number>();
    order.filter((p) => p.is_featured).forEach((p, i) => m.set(p.id, i));
    return m;
  }, [order]);

  return (
    <Page>
      <PageHeader
        label={t("common.nav.groupContent")}
        title={t("projects.reorder.title")}
        description={t("projects.reorder.hint")}
        meta={meta}
        actions={
          <Button variant="outline" onClick={() => void done()} disabled={reorder.isPending}>
            <LuCheck />
            {t("projects.reorder.done")}
          </Button>
        }
      />

      <DragDropProvider
        onDragEnd={(event) => {
          if (event.canceled) return;
          const sourceId = event.operation.source?.id;
          setOrder((prev) => {
            const next = move(prev, event);
            if (next !== prev && sourceId != null) announceAt(next, String(sourceId));
            return next;
          });
        }}
      >
        <ol
          ref={listRef}
          aria-label={t("projects.reorder.listLabel")}
          className="flex flex-col overflow-hidden rounded-panel border border-border bg-card shadow-panel"
        >
          {order.map((p, i) => (
            <SortableRow
              key={p.id}
              project={p}
              index={i}
              total={order.length}
              moved={baseline[i]?.id !== p.id}
              featuredRank={featuredRank.get(p.id)}
              disabled={reorder.isPending}
              onStep={step}
            />
          ))}
        </ol>
      </DragDropProvider>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <SaveBar
        dirty={dirty}
        pending={reorder.isPending}
        onSave={save}
        onDiscard={() => setOrder(baseline)}
        message={t("projects.reorder.unsaved")}
        saveLabel={t("projects.reorder.saveOrder")}
      />
      {guard.dialog}
    </Page>
  );
}

function SortableRow({
  project,
  index,
  total,
  moved,
  featuredRank,
  disabled,
  onStep,
}: {
  project: Project;
  index: number;
  total: number;
  moved: boolean;
  featuredRank: number | undefined;
  disabled: boolean;
  onStep: (id: string, dir: "up" | "down") => void;
}) {
  const { t, i18n } = useTranslation("cms");
  const title = projectTitle(project, i18n.language);
  const { ref, handleRef, isDragging } = useSortable({ id: project.id, index, disabled });

  return (
    <li
      ref={ref}
      data-reorder-id={project.id}
      className={cn(
        "relative flex items-center gap-2 border-b border-border bg-card px-2 py-2 last:border-b-0 sm:gap-3 sm:px-3",
        isDragging && "z-[1] opacity-60 shadow-popover",
      )}
    >
      <Hint label={t("projects.reorder.handle", { title })}>
        <button
          ref={handleRef}
          type="button"
          disabled={disabled}
          aria-label={t("projects.reorder.handle", { title })}
          className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-chip text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LuGripVertical className="size-4" aria-hidden />
        </button>
      </Hint>
      <span className="w-7 shrink-0 text-end font-mono text-xs tabular-nums text-muted-foreground" aria-hidden>
        {String(index + 1).padStart(2, "0")}
      </span>
      <ProjectThumb src={project.image_url} label={t("projects.list.noCover")} className="hidden sm:grid" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-13 font-medium text-foreground">{title}</span>
          {moved && <span aria-hidden className="cms-dot shrink-0" data-variant="ring" style={{ ["--dot-size" as string]: "6px" }} />}
        </span>
        <bdi dir="ltr" className="truncate font-mono text-2xs text-muted-foreground">
          {publicPath(project.slug)}
        </bdi>
      </div>
      {featuredRank !== undefined && (
        <Badge variant="solid" className="hidden sm:inline-flex">
          <LuStar aria-hidden />
          {t("common.status.featured")}
          <span className="font-mono tabular-nums opacity-70">{String(featuredRank + 1).padStart(2, "0")}</span>
        </Badge>
      )}
      <span className="flex shrink-0 items-center">
        <Button
          variant="ghost"
          size="icon-xs"
          data-move="up"
          disabled={disabled || index === 0}
          onClick={() => onStep(project.id, "up")}
          aria-label={t("projects.reorder.moveUp", { title })}
        >
          <LuChevronUp />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          data-move="down"
          disabled={disabled || index === total - 1}
          onClick={() => onStep(project.id, "down")}
          aria-label={t("projects.reorder.moveDown", { title })}
        >
          <LuChevronDown />
        </Button>
      </span>
    </li>
  );
}
