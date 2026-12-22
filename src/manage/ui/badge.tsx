import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/manage/lib/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-chip border px-1.5 py-px text-2xs font-medium [&_svg]:size-3",
  {
    variants: {
      variant: {
        /** Neutral metadata. */
        default: "border-border bg-surface-2/50 text-foreground",
        /** Hairline only. */
        outline: "border-border text-muted-foreground",
        /** Inverted chrome: the "featured" marker (replaces the old amber). */
        solid: "border-transparent bg-foreground text-background",
        /** Mono, uppercase, tracked: language codes, technical labels. */
        mono: "border-border font-mono uppercase tracking-[calc(0.08em*var(--tracking-scale))] text-muted-foreground",
        destructive: "border-destructive/30 bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(({ className, variant, ...props }, ref) => (
  <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
));
Badge.displayName = "Badge";
