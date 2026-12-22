import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DragDropProvider, useDroppable } from "@dnd-kit/react";
import { useSortable, isSortable } from "@dnd-kit/react/sortable";
import { move } from "@dnd-kit/helpers";
import {
  LuArrowDown,
  LuArrowUp,
  LuEllipsis,
  LuEyeOff,
  LuFolderInput,
  LuGripVertical,
  LuPencil,
  LuPlus,
  LuTrash2,
} from "react-icons/lu";
import SkillIcon from "@/components/Skills/SkillIcon";
import type { Skill, SkillGroup } from "@/lib/supabase";
import { cn } from "@/manage/lib/cn";
import { cmsKeys } from "@/manage/lib/queryKeys";
import { toast } from "@/manage/components";
import { Button } from "@/manage/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/manage/ui/dropdown-menu";
import { invalidateSkills, placeSkills } from "./api";
import { applyBoard, buildBoard, changedPlacements, locate, relocate, UNGROUPED, type Board } from "./board";
import type { ProjectRef } from "./data";
import { layerName } from "./layers";

const SKILL = "skill";
/** Below a skill tile, so hovering a neighbour wins over its layer. */
const LOW_PRIORITY = 1;

export type SaveState = "idle" | "saving" | "saved" | "error";

type Props = {
  skills: Skill[];
  groups: SkillGroup[];
  usage: Map<string, ProjectRef[]>;
  usageReady: boolean;
  /** Skill ids that pass the search / filter. null = no filter (drag enabled). */
  visibleIds: Set<string> | null;
  onEdit: (skill: Skill) => void;
  onAdd: (groupId: number | null) => void;
  onDelete: (skill: Skill) => void;
  onSaveState: (state: SaveState) => void;
};

/**
 * The stack as the landing draws it: one section per layer, top to bottom,
 * tools in layer order. Drag a tile by its grip (mouse, touch, or keyboard:
 * Space to lift, arrows to move, Space to drop, Escape to cancel) to reorder
 * within a layer or move it to another; the "…" menu offers the same moves
 * without dragging.
 *
 * Persistence is optimistic and serialized: the cache is updated at once,
 * writes go out one batch at a time, and a failure refetches the saved order.
 */
export function SkillBoard({ skills, groups, usage, usageReady, visibleIds, onEdit, onAdd, onDelete, onSaveState }: Props) {
  const { t, i18n } = useTranslation("cms");
  const qc = useQueryClient();
  const lang = i18n.language === "ar" ? "ar" : "en";

  const derived = useMemo(() => buildBoard(skills, groups), [skills, groups]);
  const [board, setBoard] = useState<Board>(derived);
  const boardRef = useRef(board);
  boardRef.current = board;
  const snapshot = useRef<Board>(derived);
  const dragging = useRef(false);

  // Follow the cache except mid-drag (the drag owns the board until drop).
  useEffect(() => {
    if (!dragging.current) setBoard(derived);
  }, [derived]);

  const maxUses = useMemo(() => {
    let m = 1;
    for (const list of usage.values()) m = Math.max(m, list.length);
    return m;
  }, [usage]);

  /* ── persistence ─────────────────────────────────────── */

  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inFlight = useRef(0);
  const savedTimer = useRef(0);
  const saveStateRef = useRef(onSaveState);
  saveStateRef.current = onSaveState;
  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  const groupLabel = (key: string) => {
    if (key === UNGROUPED) return t("skills.board.ungrouped");
    const g = groups.find((x) => String(x.id) === key);
    return g ? layerName(g, lang) : key;
  };

  /** Persist `next`, where `touched` are the layer keys whose order changed. */
  const commit = (next: Board, touched: string[], moved?: { skill: Skill; toKey: string }) => {
    const stored = qc.getQueryData<Skill[]>(cmsKeys.skills) ?? skills;
    const changes = changedPlacements(next, stored, touched);
    setBoard(next);
    if (changes.length === 0) return;

    void qc.cancelQueries({ queryKey: cmsKeys.skills });
    qc.setQueryData<Skill[]>(cmsKeys.skills, (old) => (old ? applyBoard(old, next) : old));

    inFlight.current += 1;
    window.clearTimeout(savedTimer.current);
    saveStateRef.current("saving");

    queue.current = queue.current
      .then(() => placeSkills(changes))
      .then(
        () => {
          if (moved) toast.success(t("skills.board.moved", { name: moved.skill.name, layer: groupLabel(moved.toKey) }));
          return { ok: true as const };
        },
        (err: unknown) => {
          toast.error(t("skills.board.moveFailed"), {
            description: err instanceof Error ? err.message : undefined,
          });
          return { ok: false as const };
        },
      )
      .then(async (res) => {
        inFlight.current -= 1;
        if (inFlight.current > 0) return;
        // Drained: re-read the truth (and refresh the landing's caches).
        await invalidateSkills(qc);
        saveStateRef.current(res.ok ? "saved" : "error");
        savedTimer.current = window.setTimeout(() => saveStateRef.current("idle"), res.ok ? 2000 : 8000);
      });
  };

  /** Keyboard-menu moves (no drag): to another layer, or one step. */
  const moveTo = (skill: Skill, toKey: string, toIndex?: number) => {
    const cur = boardRef.current;
    const at = locate(cur, skill.id);
    if (!at) return;
    const index = toIndex ?? (cur[toKey]?.length ?? 0);
    const next = relocate(cur, at.key, at.index, toKey, index);
    commit(next, at.key === toKey ? [toKey] : [at.key, toKey], at.key === toKey ? undefined : { skill, toKey });
  };

  /* ── screen-reader announcements ─────────────────────── */

  const names = useRef(new Map<string, string>());
  names.current = new Map(skills.map((s) => [s.id, s.name]));
  const labelRef = useRef(groupLabel);
  labelRef.current = groupLabel;
  const tRef = useRef(t);
  tRef.current = t;

  const plugins = useMemo(() => {
    const where = (source: any) => {
      if (!source || !isSortable(source) || source.group == null) return "";
      const key = String(source.group);
      const total = boardRef.current[key]?.length ?? 0;
      return tRef.current("skills.dnd.position", { position: source.index + 1, total, layer: labelRef.current(key) });
    };
    const nameOf = (id: unknown) => names.current.get(String(id)) ?? String(id);
    const config = {
      screenReaderInstructions: { draggable: t("skills.dnd.instructions") },
      announcements: {
        dragstart: ({ operation: { source } }: any) =>
          source ? tRef.current("skills.dnd.picked", { name: nameOf(source.id), where: where(source) }) : undefined,
        dragover: ({ operation: { source } }: any) =>
          source ? tRef.current("skills.dnd.over", { name: nameOf(source.id), where: where(source) }) : undefined,
        dragend: ({ operation: { source }, canceled }: any) =>
          source
            ? canceled
              ? tRef.current("skills.dnd.canceled", { name: nameOf(source.id) })
              : tRef.current("skills.dnd.dropped", { name: nameOf(source.id), where: where(source) })
            : undefined,
      },
    };
    // The Accessibility plugin is first in @dnd-kit/dom's default preset
    // (0.5.x). @dnd-kit/dom isn't a direct dependency, so it can't be
    // imported by name; configure it in place to get translated messages.
    return (defaults: any[]) => defaults.map((P, i) => (i === 0 && typeof P?.configure === "function" ? P.configure(config) : P));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  /* ── render ──────────────────────────────────────────── */

  const columns = useMemo(() => {
    const keys = groups.map((g) => String(g.id));
    // "No layer" only when something is in it: the landing doesn't show it.
    if ((board[UNGROUPED]?.length ?? 0) > 0) keys.push(UNGROUPED);
    return keys;
  }, [groups, board]);

  const filtering = visibleIds !== null;
  const layerTargets = groups.map((g) => ({ key: String(g.id), label: layerName(g, lang) }));

  return (
    <DragDropProvider
      plugins={plugins as never}
      onDragStart={() => {
        dragging.current = true;
        snapshot.current = boardRef.current;
      }}
      onDragOver={(event) => {
        if (event.operation.source?.type !== SKILL) return;
        setBoard((items) => move(items, event));
      }}
      onDragEnd={(event) => {
        dragging.current = false;
        const before = snapshot.current;
        if (event.canceled) {
          setBoard(before);
          return;
        }
        const { source } = event.operation;
        let next = boardRef.current;
        // Where it started comes from the snapshot (a sortable's initialGroup
        // can already reflect the keyboard's intermediate moves).
        const from = source ? locate(before, String(source.id)) : null;
        // Prefer the sortable's final position: the last dragover setState
        // may not have flushed when the drop fires.
        if (from && isSortable(source) && source.group != null) {
          const relocated = relocate(before, from.key, from.index, String(source.group), source.index);
          if (relocated !== before) next = relocated;
        }
        const to = source ? locate(next, String(source.id)) : null;
        const fromKey = from?.key ?? null;
        const toKey = to?.key ?? null;
        const touched = fromKey && toKey ? [...new Set([fromKey, toKey])] : Object.keys(next);
        // Dropped where it started: nothing to write (don't renumber on a click).
        const same = touched.every((k) => sameOrder(before[k], next[k]));
        if (same) {
          setBoard(before);
          return;
        }
        const skill = source ? skills.find((s) => s.id === String(source.id)) : undefined;
        commit(next, touched, skill && fromKey && toKey && fromKey !== toKey ? { skill, toKey } : undefined);
      }}
    >
      <ol className="flex flex-col gap-8" aria-label={t("skills.board.label")}>
        {columns.map((key, index) => {
          const group = groups.find((g) => String(g.id) === key) ?? null;
          const items = board[key] ?? [];
          const shown = filtering ? items.filter((s) => visibleIds!.has(s.id)) : items;
          if (filtering && shown.length === 0) return null;
          const uses = items.reduce((n, s) => n + (usage.get(s.id)?.length ?? 0), 0);
          return (
            <Layer
              key={key}
              id={key}
              index={key === UNGROUPED ? null : index}
              name={group ? layerName(group, lang) : t("skills.board.ungrouped")}
              altName={group ? { text: layerName(group, lang === "ar" ? "en" : "ar"), lang: lang === "ar" ? "en" : "ar" } : null}
              meta={
                key === UNGROUPED
                  ? t("skills.board.ungroupedHint")
                  : usageReady
                    ? t("skills.board.layerMeta", { count: items.length, uses })
                    : t("skills.board.layerMetaTools", { count: items.length })
              }
              onAdd={group ? () => onAdd(group.id) : undefined}
              empty={items.length === 0}
            >
              {shown.map((skill, i) => (
                <Tile
                  key={skill.id}
                  skill={skill}
                  index={i}
                  groupKey={key}
                  disabled={filtering}
                  uses={usage.get(skill.id)?.length ?? 0}
                  usageReady={usageReady}
                  weight={Math.sqrt((usage.get(skill.id)?.length ?? 0) / maxUses)}
                  canMoveEarlier={!filtering && i > 0}
                  canMoveLater={!filtering && i < items.length - 1}
                  layers={layerTargets.filter((l) => l.key !== key)}
                  onEdit={() => onEdit(skill)}
                  onDelete={() => onDelete(skill)}
                  onMoveStep={(delta) => moveTo(skill, key, i + delta)}
                  onMoveTo={(toKey) => moveTo(skill, toKey)}
                />
              ))}
            </Layer>
          );
        })}
      </ol>
    </DragDropProvider>
  );
}

const sameOrder = (a: Skill[] = [], b: Skill[] = []) => a.length === b.length && a.every((s, i) => s.id === b[i]?.id);

/* ── Layer ─────────────────────────────────────────────── */

function Layer({
  id,
  index,
  name,
  altName,
  meta,
  onAdd,
  empty,
  children,
}: {
  id: string;
  index: number | null;
  name: string;
  /** The layer's name in the other language, as a quiet second label. */
  altName: { text: string; lang: "en" | "ar" } | null;
  meta: string;
  onAdd?: () => void;
  empty: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("cms");
  const { ref, isDropTarget } = useDroppable({ id, type: "layer", accept: SKILL, collisionPriority: LOW_PRIORITY });
  const headingId = `layer-${id}`;

  return (
    <li className="flex flex-col gap-3" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <h2 id={headingId} className="flex items-baseline gap-2.5">
          {index !== null && (
            <span aria-hidden className="font-mono text-2xs tabular-nums text-muted-foreground">
              {String(index + 1).padStart(2, "0")}
            </span>
          )}
          <span className="font-display text-base font-semibold leading-6 text-foreground">{name}</span>
          {altName && altName.lang && altName.text !== name && (
            <span className="text-13 text-muted-foreground" lang={altName.lang} dir={altName.lang === "ar" ? "rtl" : "ltr"}>
              {altName.text}
            </span>
          )}
        </h2>
        <span aria-hidden className="mb-2 hidden h-px min-w-6 flex-1 bg-border sm:block" />
        <span className="text-2xs ltr:font-mono text-muted-foreground sm:mb-0.5">{meta}</span>
        {onAdd && (
          <Button variant="ghost" size="icon-xs" onClick={onAdd} aria-label={t("skills.board.addTo", { layer: name })} className="-me-1.5">
            <LuPlus />
          </Button>
        )}
      </div>
      <ul
        ref={ref}
        className={cn(
          "grid min-h-[3.75rem] grid-cols-1 gap-2 rounded-panel transition-[background-color,box-shadow] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
          isDropTarget && "bg-accent ring-1 ring-border-strong ring-offset-4 ring-offset-background",
        )}
      >
        {children}
        {empty && (
          <li className="col-span-full flex min-h-[3.75rem] items-center justify-center rounded-panel border border-dashed border-border-strong/70 px-4 text-center text-xs text-muted-foreground">
            {t("skills.board.dropHere")}
          </li>
        )}
      </ul>
    </li>
  );
}

/* ── Tile ──────────────────────────────────────────────── */

type TileProps = {
  skill: Skill;
  index: number;
  groupKey: string;
  disabled: boolean;
  uses: number;
  usageReady: boolean;
  /** sqrt(uses / max): the landing's size weight, drawn as a hairline meter. */
  weight: number;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  layers: { key: string; label: string }[];
  onEdit: () => void;
  onDelete: () => void;
  onMoveStep: (delta: -1 | 1) => void;
  onMoveTo: (key: string) => void;
};

function Tile({
  skill,
  index,
  groupKey,
  disabled,
  uses,
  usageReady,
  weight,
  canMoveEarlier,
  canMoveLater,
  layers,
  onEdit,
  onDelete,
  onMoveStep,
  onMoveTo,
}: TileProps) {
  const { t } = useTranslation("cms");
  const { ref, handleRef, isDragging } = useSortable({
    id: skill.id,
    index,
    group: groupKey,
    type: SKILL,
    accept: SKILL,
    disabled,
  });
  const unshipped = usageReady && uses === 0;

  return (
    <li
      ref={ref}
      data-dragging={isDragging || undefined}
      className={cn(
        "group/tile relative flex min-w-0 items-center gap-1 overflow-hidden rounded-control border border-border bg-card py-1.5 pe-1 ps-1 shadow-panel transition-[border-color,box-shadow]",
        "hover:border-border-strong focus-within:border-border-strong",
        isDragging && "z-sticky border-border-strong shadow-popover ring-2 ring-ring/30",
        !skill.is_visible && "border-dashed",
      )}
    >
      <button
        ref={handleRef as (el: Element | null) => void}
        type="button"
        disabled={disabled}
        aria-label={t("skills.board.dragHandle", { name: skill.name })}
        className={cn(
          "grid h-9 w-6 shrink-0 touch-none place-items-center rounded-chip text-muted-foreground/70 outline-none transition-colors",
          "hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          disabled ? "cursor-not-allowed opacity-40" : "cursor-grab active:cursor-grabbing",
        )}
      >
        <LuGripVertical className="size-3.5" aria-hidden />
      </button>

      <button
        type="button"
        onClick={onEdit}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-chip py-0.5 pe-1 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-chip border border-border bg-surface-2/50 text-foreground",
            (unshipped || !skill.is_visible) && "text-muted-foreground",
          )}
        >
          <SkillIcon skill={{ ...skill, color: "currentColor" }} size={18} />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={cn("truncate text-13 font-medium leading-5", unshipped ? "text-muted-foreground" : "text-foreground")}>
            <bdi>{skill.name}</bdi>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-2xs ltr:font-mono leading-4 text-muted-foreground">
            {!skill.is_visible && (
              <>
                <LuEyeOff className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{t("skills.tile.hidden")}</span>
                <span aria-hidden>·</span>
              </>
            )}
            {!usageReady ? (
              <span className="inline-block h-2 w-14 animate-pulse rounded-full bg-muted" aria-hidden />
            ) : unshipped ? (
              <span className="inline-flex items-center gap-1.5 truncate">
                <span aria-hidden className="cms-dot" data-variant="ring" style={{ ["--dot-size" as string]: "6px" }} />
                {t("skills.tile.notShipped")}
              </span>
            ) : (
              <span className="truncate">{t("skills.tile.usedIn", { count: uses })}</span>
            )}
          </span>
        </span>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t("skills.tile.actions", { name: skill.name })}
            className="shrink-0 opacity-100 sm:opacity-0 sm:group-hover/tile:opacity-100 sm:group-focus-within/tile:opacity-100 sm:data-[state=open]:opacity-100"
          >
            <LuEllipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[12rem]">
          <DropdownMenuItem onSelect={onEdit}>
            <LuPencil />
            {t("common.actions.edit")}
          </DropdownMenuItem>
          {layers.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={disabled}>
                <LuFolderInput />
                {t("skills.tile.moveTo")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-[11rem]">
                {layers.map((l) => (
                  <DropdownMenuItem key={l.key} onSelect={() => onMoveTo(l.key)}>
                    {l.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem disabled={!canMoveEarlier} onSelect={() => onMoveStep(-1)}>
            <LuArrowUp />
            {t("skills.tile.moveEarlier")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canMoveLater} onSelect={() => onMoveStep(1)}>
            <LuArrowDown />
            {t("skills.tile.moveLater")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={onDelete}>
            <LuTrash2 />
            {t("common.actions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {usageReady && uses > 0 && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 start-0 h-px bg-foreground/35"
          style={{ width: `${Math.max(weight * 100, 4).toFixed(1)}%` }}
        />
      )}
    </li>
  );
}
