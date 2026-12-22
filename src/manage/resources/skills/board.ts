import type { Skill, SkillGroup } from "@/lib/supabase";
import type { Placement } from "./api";

/** Column key for skills with no layer (the landing doesn't show them). */
export const UNGROUPED = "none";

export type Board = Record<string, Skill[]>;

export const keyOfGroup = (groupId: number | null) => (groupId == null ? UNGROUPED : String(groupId));
export const groupOfKey = (key: string): number | null => (key === UNGROUPED ? null : Number(key));

export const bySortOrder = (a: Skill, b: Skill) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);

/** Skills bucketed by layer, each bucket in display order. Every layer gets a
 *  bucket (empty layers are still drop targets); "none" always exists. */
export function buildBoard(skills: Skill[], groups: SkillGroup[]): Board {
  const board: Board = { [UNGROUPED]: [] };
  for (const g of groups) board[String(g.id)] = [];
  for (const s of [...skills].sort(bySortOrder)) {
    // A group id that no longer exists reads as "no layer".
    const key = board[keyOfGroup(s.group_id)] ? keyOfGroup(s.group_id) : UNGROUPED;
    board[key].push(s);
  }
  return board;
}

/** Every skill's position as the board shows it (index = sort_order). */
export function toPlacements(board: Board): Placement[] {
  return Object.entries(board).flatMap(([key, items]) =>
    items.map((s, i) => ({ id: s.id, group_id: groupOfKey(key), sort_order: i })),
  );
}

/**
 * Positions in the given layers that differ from what the rows store. The
 * whole layer is renumbered 0..n-1 rather than only the moved rows: stored
 * orders can be sparse (the 0008 migration uses 10, 20, …), and renumbering
 * only part of a layer would interleave old and new numbers.
 */
export function changedPlacements(board: Board, stored: Skill[], keys: string[]): Placement[] {
  const prev = new Map(stored.map((s) => [s.id, s]));
  const scope = Object.fromEntries(keys.filter((k) => board[k]).map((k) => [k, board[k]]));
  return toPlacements(scope).filter((p) => {
    const old = prev.get(p.id);
    return !old || old.group_id !== p.group_id || old.sort_order !== p.sort_order;
  });
}

/** Move one item; clamps the target index. */
export function relocate(board: Board, fromKey: string, fromIndex: number, toKey: string, toIndex: number): Board {
  if (fromKey === toKey && fromIndex === toIndex) return board;
  const source = [...(board[fromKey] ?? [])];
  if (fromIndex < 0 || fromIndex >= source.length) return board;
  const [item] = source.splice(fromIndex, 1);
  if (fromKey === toKey) {
    source.splice(Math.max(0, Math.min(toIndex, source.length)), 0, item);
    return { ...board, [fromKey]: source };
  }
  const target = [...(board[toKey] ?? [])];
  target.splice(Math.max(0, Math.min(toIndex, target.length)), 0, item);
  return { ...board, [fromKey]: source, [toKey]: target };
}

/** Find a skill on the board. */
export function locate(board: Board, id: string): { key: string; index: number } | null {
  for (const [key, items] of Object.entries(board)) {
    const index = items.findIndex((s) => s.id === id);
    if (index >= 0) return { key, index };
  }
  return null;
}

/** Stamp each skill with the group / order it sits at, for the cache. */
export function applyBoard(skills: Skill[], board: Board): Skill[] {
  const at = new Map(toPlacements(board).map((p) => [p.id, p]));
  return skills.map((s) => {
    const p = at.get(s.id);
    return p ? { ...s, group_id: p.group_id, sort_order: p.sort_order } : s;
  });
}
