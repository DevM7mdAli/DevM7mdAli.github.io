import * as React from "react";
import { cn } from "@/manage/lib/cn";
import { controlClass } from "./input";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Grows with its content where `field-sizing` is supported (Chromium). */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        controlClass,
        "block min-h-[5.5rem] max-h-[28rem] py-2 leading-relaxed [field-sizing:content]",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
