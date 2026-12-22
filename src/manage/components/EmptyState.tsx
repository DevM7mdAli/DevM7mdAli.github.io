import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { LuInbox } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";

export type EmptyStateProps = {
  icon?: IconType;
  /** Optional mono eyebrow above the title (e.g. "404"). */
  label?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Usually one primary button ("New project"). */
  action?: ReactNode;
  /** `inline` drops the dashed frame, for use inside a table/card. */
  variant?: "framed" | "inline";
  /** Heading level for the title; use "h1" when the empty state is the page. */
  titleAs?: "h1" | "h2" | "h3" | "p";
  className?: string;
};

export function EmptyState({ icon: Icon = LuInbox, label, title, description, action, variant = "framed", titleAs: Title = "p", className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-14 text-center",
        variant === "framed" && "rounded-panel border border-dashed border-border-strong/70",
        className,
      )}
    >
      <span className="grid size-11 place-items-center rounded-full border border-border bg-surface text-muted-foreground shadow-panel">
        <Icon className="size-5" aria-hidden />
      </span>
      {label && <span className="cms-label">{label}</span>}
      <div className="flex max-w-sm flex-col gap-1">
        <Title className="font-display text-base font-semibold text-foreground">{title}</Title>
        {description && <div className="text-13 leading-relaxed text-muted-foreground">{description}</div>}
      </div>
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
