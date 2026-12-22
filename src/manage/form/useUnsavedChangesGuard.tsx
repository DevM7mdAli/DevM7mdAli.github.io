import { useCallback, useEffect, useRef, type ReactElement } from "react";
import { useBlocker, type BlockerFunction } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/manage/components/ConfirmDialog";

export type UnsavedChangesGuard = {
  /** Render this somewhere in the screen (it is the confirm dialog). */
  dialog: ReactElement;
  /**
   * Let the next navigation through without asking. Call right before you
   * navigate after a successful save (the form may still read as dirty in
   * the same tick):  guard.skipNext(); navigate(`/manage/projects/${id}`);
   */
  skipNext: () => void;
};

/**
 * Blocks in-app navigation (links, back button, palette) while `when` is
 * true and asks "Discard unsaved changes?"; also arms the browser's own
 * beforeunload prompt for reloads and tab closes. Uses react-router's
 * useBlocker, which needs the data router (createBrowserRouter in App.tsx).
 *
 *   const guard = useUnsavedChangesGuard(form.formState.isDirty);
 *   return <form>…{guard.dialog}</form>;
 */
export function useUnsavedChangesGuard(when: boolean): UnsavedChangesGuard {
  const { t } = useTranslation("cms");
  const skip = useRef(false);
  const proceeding = useRef(false);

  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) => {
        if (skip.current) {
          skip.current = false;
          return false;
        }
        return when && currentLocation.pathname !== nextLocation.pathname;
      },
      [when],
    ),
  );

  useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [when]);

  // If the form becomes clean while the dialog is up (e.g. saved), let go.
  useEffect(() => {
    if (blocker.state === "blocked" && !when) blocker.reset();
  }, [blocker, when]);

  const dialog = (
    <ConfirmDialog
      open={blocker.state === "blocked"}
      onOpenChange={(open) => {
        // ConfirmDialog also closes itself after onConfirm; don't undo the proceed.
        if (proceeding.current) {
          proceeding.current = false;
          return;
        }
        if (!open && blocker.state === "blocked") blocker.reset();
      }}
      title={t("common.guard.title")}
      description={t("common.guard.description")}
      cancelLabel={t("common.guard.stay")}
      confirmLabel={t("common.guard.leave")}
      destructive
      onConfirm={() => {
        if (blocker.state !== "blocked") return;
        proceeding.current = true;
        blocker.proceed();
      }}
    />
  );

  return { dialog, skipNext: useCallback(() => (skip.current = true), []) as () => void };
}
