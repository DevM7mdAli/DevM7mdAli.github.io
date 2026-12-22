import * as React from "react";
import { cn } from "@/manage/lib/cn";

/** Shared look for every text-like control (Input, Textarea, SelectTrigger). */
export const controlClass =
  "w-full rounded-control border border-input bg-surface px-3 text-sm text-foreground " +
  "transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/80 " +
  "hover:border-border-strong focus-visible:outline-none focus-visible:border-ring/50 focus-visible:ring-[3px] focus-visible:ring-ring/10 " +
  "disabled:cursor-not-allowed disabled:opacity-50 " +
  "aria-[invalid=true]:border-destructive/70 aria-[invalid=true]:ring-destructive/15";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        controlClass,
        "h-9 py-1 file:me-3 file:border-0 file:bg-transparent file:text-sm file:font-medium",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
