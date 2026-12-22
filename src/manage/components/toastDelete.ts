import { useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";
import i18n from "@/i18n";

/*
 * Deferred delete with Undo.
 *
 * Nothing is deleted when the user clicks "Delete". The rows are hidden at
 * once (any list that filters through usePendingDeletes / DataTable's
 * `deleteScope` drops them), a toast offers Undo for ~5 s, and only then is
 * `commit()` called. Undo, or a failed commit, simply un-hides them. Because
 * hiding is a filter rather than a cache edit, a background refetch during
 * the window cannot resurrect the row.
 *
 * Usage (single row):
 *
 *   toastDelete({
 *     scope: "projects",
 *     ids: [project.id],
 *     message: t("common.delete.deleted", { name: project.title_en }),
 *     commit: () => deleteProject(project.id),
 *     onCommitted: () => queryClient.invalidateQueries({ queryKey: cmsKeys.projects }),
 *   });
 *
 * Bulk: pass every id and a commit that deletes them all, with
 * message: t("common.delete.deletedMany", { count: ids.length }).
 *
 * Lists: <DataTable deleteScope="projects" …/> hides pending rows for you;
 * anything else calls `usePendingDeletes("projects")` and filters.
 */

type Key = `${string}:${string}`;
const pending = new Set<Key>();
const listeners = new Set<() => void>();
let version = 0;

const keyOf = (scope: string, id: string | number): Key => `${scope}:${id}`;

function emit() {
  version += 1;
  listeners.forEach((l) => l());
}
function add(scope: string, ids: (string | number)[]) {
  ids.forEach((id) => pending.add(keyOf(scope, id)));
  emit();
}
function remove(scope: string, ids: (string | number)[]) {
  ids.forEach((id) => pending.delete(keyOf(scope, id)));
  emit();
}

// Leaving the page inside the undo window would silently cancel the delete.
// Ask first; staying lets the timers finish.
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (pending.size === 0) return;
    e.preventDefault();
    e.returnValue = "";
  });
}

export type ToastDeleteOptions = {
  /** Namespace for ids, e.g. "projects", "categories". */
  scope: string;
  ids: (string | number)[];
  /** Toast text, already translated. */
  message: string;
  /** The real delete. Runs once the undo window closes. */
  commit: () => Promise<unknown>;
  /** After the commit (invalidate queries here). Awaited before the rows
   *  are un-hidden, so a refetch replaces them without a flash. Also runs
   *  after a failed commit, since a bulk delete may have half-applied. */
  onCommitted?: () => unknown | Promise<unknown>;
  /** Error toast title on failure. Defaults to a generic message. */
  errorMessage?: string;
  /** Undo window in ms. Default 5000. */
  delayMs?: number;
};

export function toastDelete({
  scope,
  ids,
  message,
  commit,
  onCommitted,
  errorMessage,
  delayMs = 5000,
}: ToastDeleteOptions) {
  const t = i18n.getFixedT(null, "cms");
  let settled = false;
  add(scope, ids);

  const run = async () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    toast.dismiss(toastId);
    try {
      await commit();
      await onCommitted?.();
    } catch (err) {
      toast.error(errorMessage ?? t("common.delete.failedMany"), {
        description: err instanceof Error ? err.message : undefined,
      });
      // A bulk commit can fail part-way: some rows are already gone. Re-read
      // before un-hiding, or the deleted ones would reappear from the cache.
      try {
        await onCommitted?.();
      } catch {
        /* the error toast above already covers it */
      }
    } finally {
      remove(scope, ids);
    }
  };

  const undo = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    toast.dismiss(toastId);
    remove(scope, ids);
    toast(t("common.delete.restored"), { duration: 2000 });
  };

  // The toast's own timer drives the commit, so hovering it (or switching
  // tabs) pauses the countdown exactly as it pauses the toast. Swiping it
  // away counts as "don't undo". A long safety timer covers the toaster
  // being unmounted mid-window.
  const toastId = toast(message, {
    duration: delayMs,
    action: { label: t("common.actions.undo"), onClick: undo },
    onAutoClose: () => void run(),
    onDismiss: () => void run(),
  });
  const timer = window.setTimeout(run, Math.max(delayMs * 12, 60_000));

  return {
    /** Restore now. */
    undo,
    /** Skip the remaining wait and delete now. */
    flush: () => {
      window.clearTimeout(timer);
      void run();
    },
  };
}

/** Ids in `scope` currently waiting out their undo window. */
export function usePendingDeletes(scope: string | undefined) {
  const v = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
  );
  return useMemo(() => {
    const ids = new Set<string>();
    if (scope) pending.forEach((k) => k.startsWith(`${scope}:`) && ids.add(k.slice(scope.length + 1)));
    return ids;
    // `v` is the change signal for the module-level set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, v]);
}
