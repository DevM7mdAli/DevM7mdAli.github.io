import * as React from "react";
import { cn } from "@/manage/lib/cn";

/** Keyboard key hint, e.g. <Kbd>⌘</Kbd><Kbd>K</Kbd>. Shortcuts read LTR in
 *  both languages; wrap a sequence of keys in <KbdGroup>. */
export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      dir="ltr"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-chip border border-border bg-surface-2/60 px-1 font-mono text-2xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function KbdGroup({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span dir="ltr" className={cn("inline-flex items-center gap-0.5", className)} {...props} />;
}
