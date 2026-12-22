import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { LuX } from "react-icons/lu";
import { useTranslation } from "react-i18next";
import { cn } from "@/manage/lib/cn";
import { overlayClass, useReturnFocus } from "./dialog";

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetPortal = SheetPrimitive.Portal;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

/** `start` / `end` are logical: in Arabic a start sheet comes from the right. */
const sheetVariants = cva(
  "fixed z-overlay flex flex-col gap-0 bg-popover text-popover-foreground shadow-popover transition ease-out focus:outline-none " +
    "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=open]:duration-300",
  {
    variants: {
      side: {
        start:
          "inset-y-0 start-0 h-full w-[85vw] max-w-xs border-e border-border " +
          "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left rtl:data-[state=closed]:slide-out-to-right rtl:data-[state=open]:slide-in-from-right",
        end:
          "inset-y-0 end-0 h-full w-[85vw] max-w-md border-s border-border " +
          "data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right rtl:data-[state=closed]:slide-out-to-left rtl:data-[state=open]:slide-in-from-left",
        bottom:
          "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-panel border-t border-border data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
      },
    },
    defaultVariants: { side: "end" },
  },
);

export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof SheetPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content> &
    VariantProps<typeof sheetVariants> & { hideClose?: boolean }
>(({ side = "end", className, children, hideClose, onOpenAutoFocus, onCloseAutoFocus, ...props }, ref) => {
  const { t } = useTranslation("cms");
  const returnFocus = useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus });
  return (
    <SheetPortal>
      <SheetPrimitive.Overlay className={overlayClass} />
      <SheetPrimitive.Content ref={ref} className={cn(sheetVariants({ side }), className)} {...returnFocus} {...props}>
        {children}
        {!hideClose && (
          <SheetPrimitive.Close className="absolute end-3 top-3 grid size-8 place-items-center rounded-chip text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <LuX className="size-4" aria-hidden />
            <span className="sr-only">{t("common.actions.close")}</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
});
SheetContent.displayName = "SheetContent";
