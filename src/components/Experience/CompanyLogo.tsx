import { useState } from "react";

type Props = {
  name: string;
  logo_url: string | null;
  size?: number;
};

/** Company mark, falling back to initials when there's no logo or it 404s. */
export default function CompanyLogo({ name, logo_url, size = 48 }: Props) {
  // Tracks the URL that failed rather than a boolean, so a different logo
  // arriving later (locale switch, admin edit) gets its own attempt.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  // "Shaguf | شغوف": initials of the first name, not of the divider.
  const initials = name
    .split("|")[0]
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const box = {
    width: size,
    height: size,
    borderRadius: size / 4,
    flexShrink: 0,
  } as const;

  if (logo_url && failedUrl !== logo_url) {
    return (
      <img
        src={logo_url}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="object-contain"
        style={{ ...box, background: "var(--color-surface-2)", padding: size / 8 }}
        onError={() => setFailedUrl(logo_url)}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={name}
      className="flex items-center justify-center font-bold"
      style={{
        ...box,
        background: "var(--color-surface-2)",
        border: "1px solid var(--color-border)",
        color: "var(--color-accent)",
        fontFamily: "var(--font-display)",
        fontSize: size * 0.3,
      }}
    >
      {initials}
    </div>
  );
}
