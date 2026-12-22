import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/manage/lib/cn";
import { isModKey, modKeyLabel } from "@/manage/lib/platform";
import { Button } from "@/manage/ui/button";
import { Kbd } from "@/manage/ui/kbd";

export type SaveBarProps = {
  /** Usually form.formState.isDirty. */
  dirty: boolean;
  /** Usually mutation.isPending (or form.formState.isSubmitting). */
  pending?: boolean;
  /** Usually form.handleSubmit(onValid). Also bound to ⌘S / Ctrl+S. */
  onSave: () => void;
  /** Usually () => form.reset(). Hidden while the form is clean. */
  onDiscard: () => void;
  /** Keep the bar visible on a clean form (create screens need "Create"). */
  alwaysVisible?: boolean;
  /** Blocks saving, e.g. while an image is still uploading. */
  disabled?: boolean;
  saveLabel?: string;
  /** Replaces "Unsaved changes". */
  message?: ReactNode;
  className?: string;
};

/**
 * Floating bar pinned to the bottom of the content column whenever the form
 * has unsaved changes: "Unsaved changes · Discard · Save". ⌘S / Ctrl+S saves
 * from anywhere on the page (and never opens the browser's Save dialog).
 * Render it as the last child of the <form>.
 */
export function SaveBar({
  dirty,
  pending = false,
  onSave,
  onDiscard,
  alwaysVisible = false,
  disabled = false,
  saveLabel,
  message,
  className,
}: SaveBarProps) {
  const { t } = useTranslation("cms");
  const visible = dirty || pending || alwaysVisible;
  const canSave = (dirty || alwaysVisible) && !pending && !disabled;

  // Latest values for the global shortcut without re-binding every render.
  const latest = useRef({ canSave, onSave });
  latest.current = { canSave, onSave };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isModKey(e) || e.key.toLowerCase() !== "s" || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (latest.current.canSave) latest.current.onSave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="region"
          aria-label={t("common.saveBar.region")}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          className={cn(
            "sticky bottom-4 z-sticky mx-auto mt-2 flex w-full max-w-xl items-center gap-3 rounded-control border border-border bg-popover/95 py-2 pe-2 ps-4 shadow-popover backdrop-blur",
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2.5 text-13" aria-live="polite">
            <span aria-hidden className="cms-dot" data-variant={pending ? "filled" : "ring"} style={{ ["--dot-size" as string]: "7px" }} />
            <span className="truncate font-medium">
              {pending ? t("common.saveBar.saving") : (message ?? (dirty ? t("common.saveBar.unsaved") : null))}
            </span>
          </span>
          {dirty && (
            <Button type="button" variant="ghost" size="sm" onClick={onDiscard} disabled={pending}>
              {t("common.actions.discard")}
            </Button>
          )}
          <Button type="submit" size="sm" pending={pending} disabled={!canSave} onClick={(e) => { e.preventDefault(); onSave(); }} aria-keyshortcuts="Meta+S Control+S">
            {saveLabel ?? t("common.actions.save")}
            <Kbd className="-me-1 border-transparent bg-white/10 text-current opacity-70 hidden sm:inline-flex">{modKeyLabel}S</Kbd>
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
