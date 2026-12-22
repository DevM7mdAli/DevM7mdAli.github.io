import { cn } from "@/manage/lib/cn";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-chip bg-foreground/[0.06]", className)}
      {...props}
    />
  );
}
