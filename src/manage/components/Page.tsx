import { cn } from "@/manage/lib/cn";

const widths = {
  /** Lists, tables, dashboards. */
  default: "max-w-6xl",
  /** Editors and settings forms: a comfortable line length. */
  narrow: "max-w-3xl",
  full: "max-w-none",
} as const;

/** Content column every screen renders inside. */
export function Page({
  width = "default",
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { width?: keyof typeof widths }) {
  return (
    <div
      className={cn("mx-auto flex w-full flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8", widths[width], className)}
      {...props}
    />
  );
}
