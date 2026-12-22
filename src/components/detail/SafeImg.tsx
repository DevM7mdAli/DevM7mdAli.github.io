import { useState, type ReactNode } from "react";

/** A decorative cover that steps aside when it can't load, instead of leaving
    the browser's broken-image mark in a lit frame. */
export default function SafeImg({ src, fallback = null }: { src?: string | null; fallback?: ReactNode }) {
  // The URL that failed, not a flag, so a new image gets its own attempt.
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt=""
      width={1600}
      height={1000}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(src)}
    />
  );
}
