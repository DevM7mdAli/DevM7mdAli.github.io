import { cn } from "@/manage/lib/cn";

export type StatusDotVariant = "filled" | "ring" | "muted" | "danger";

export type StatusDotProps = {
  /**
   * The landing's commit dot. Conventions:
   *   filled → live / published / featured / current
   *   ring   → draft / pending / not yet live
   *   muted  → hidden / archived (dashed, dim)
   *   danger → failed (the one red; use sparingly)
   */
  variant?: StatusDotVariant;
  /** Always required: the dot alone never carries meaning. */
  label: string;
  /** Show the label next to the dot (default) or keep it for screen readers only. */
  showLabel?: boolean;
  size?: number;
  className?: string;
};

export function StatusDot({ variant = "filled", label, showLabel = true, size = 8, className }: StatusDotProps) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-13", className)}>
      <span
        aria-hidden
        className="cms-dot"
        data-variant={variant}
        style={{ ["--dot-size" as string]: `${size}px` }}
      />
      <span className={cn(showLabel ? "text-foreground" : "sr-only")}>{label}</span>
    </span>
  );
}
