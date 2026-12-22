import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/manage/ui/alert-dialog";
import { Button } from "@/manage/ui/button";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Defaults to "Confirm" (or "Delete" when destructive). */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button. Focus still starts on Cancel. */
  destructive?: boolean;
  /**
   * May return a promise: the button shows a spinner and the dialog stays
   * open until it settles. It closes on success; on rejection it stays open
   * (surface the error yourself, e.g. with toast.error).
   */
  onConfirm: () => void | Promise<unknown>;
  /** Extra content between the description and the buttons. */
  children?: ReactNode;
};

/**
 * Controlled confirmation (Radix AlertDialog: role="alertdialog", focus trap,
 * Escape cancels, focus returns to the trigger). For one-off questions the
 * promise form is shorter: `if (await confirm({...})) …` via useConfirm().
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const { t } = useTranslation("cms");
  const [pending, setPending] = useState(false);

  const handleConfirm = async () => {
    const result = onConfirm();
    if (!(result instanceof Promise)) {
      onOpenChange(false);
      return;
    }
    setPending(true);
    try {
      await result;
      onOpenChange(false);
    } catch {
      /* caller reports the error; keep the dialog so they can retry */
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {children && <div className="px-5 pb-4">{children}</div>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel ?? t("common.actions.cancel")}</AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "default"} pending={pending} onClick={handleConfirm}>
            {confirmLabel ?? (destructive ? t("common.actions.delete") : t("common.actions.confirm"))}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ── Promise API ───────────────────────────────────────── */

export type ConfirmOptions = Omit<ConfirmDialogProps, "open" | "onOpenChange" | "onConfirm" | "children">;
type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: "Delete 3 projects?", destructive: true }))) return;
 */
export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error("useConfirm must be used inside the CMS (CmsRoot)");
  return fn;
}

/** Hosts the single promise-driven dialog. Mounted once by CmsRoot. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((opts) => {
    resolver.current?.(false);
    setOptions(opts);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && (
        <ConfirmDialog
          {...options}
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) settle(false);
          }}
          onConfirm={() => settle(true)}
        />
      )}
    </ConfirmContext.Provider>
  );
}
