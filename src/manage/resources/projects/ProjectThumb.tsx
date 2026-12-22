import { useState } from "react";
import { LuImage } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";

/** Small 16:10 cover for lists. Falls back to a quiet placeholder. */
export function ProjectThumb({ src, label, className }: { src: string | null | undefined; label: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const show = src && !failed;
  return (
    <span
      className={cn(
        "relative grid h-9 w-14 shrink-0 place-items-center overflow-hidden rounded-chip border border-border bg-surface-2/60 text-muted-foreground",
        className,
      )}
    >
      {show ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <>
          <LuImage className="size-3.5" aria-hidden />
          <span className="sr-only">{label}</span>
        </>
      )}
    </span>
  );
}
