import me from "@/data/me.json";
import type { ProfileSettings } from "@/lib/supabase";
import { cmsSchema, z } from "@/manage/form";

/*
 * Profile data rules, shared by the profile editor and the overview's health
 * checks. Pure: no React.
 */

/**
 * What the public site shows when a profile column is empty. `useProfile()`
 * falls back with `||`, so an empty string (or a missing row) means "use the
 * bundled value from src/data/me.json", never "show nothing".
 */
export const PROFILE_DEFAULTS = {
  resume_url: me.resumeLink,
  linkedin_url: me.linkedLink,
  github_url: me.GitHubLink,
  x_url: me.XLink,
  email: me.Email,
} as const;

export type LinkKey = "linkedin_url" | "github_url" | "x_url";

export const OLD_DOMAIN = "mohammed-alajmi.me";
export const CURRENT_DOMAIN = "mohammed.win";

/** True when a URL (or any string holding one) still points at the old domain. */
export function pointsAtOldDomain(value: string | null | undefined): boolean {
  return Boolean(value && value.toLowerCase().includes(OLD_DOMAIN));
}

/** Hostname without "www.", or null if the string isn't a URL. */
export function hostOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Online resume builders whose share links the owner doesn't control. */
const RESUME_BUILDERS = [
  "flowcv.com",
  "flowcv.io",
  "canva.com",
  "resume.io",
  "novoresume.com",
  "zety.com",
  "kickresume.com",
  "enhancv.com",
  "standardresume.co",
  "rxresu.me",
  "resumake.io",
  "visualcv.com",
  "livecareer.com",
];

/** The builder's host when `url` is hosted on one, else null. */
export function resumeBuilderHost(url: string | null | undefined): string | null {
  const host = hostOf(url);
  if (!host) return null;
  return RESUME_BUILDERS.find((b) => host === b || host.endsWith(`.${b}`)) ?? null;
}

/** A file in Supabase Storage (i.e. uploaded through the CMS). */
export function isStoredFile(url: string | null | undefined): boolean {
  return Boolean(url && /\/storage\/v1\/object\/public\//.test(url));
}

/** Hosts each social link is expected to live on (a soft hint, never blocking). */
export const LINK_HOSTS: Record<LinkKey, { site: string; hosts: string[] }> = {
  linkedin_url: { site: "LinkedIn", hosts: ["linkedin.com"] },
  github_url: { site: "GitHub", hosts: ["github.com"] },
  x_url: { site: "X", hosts: ["x.com", "twitter.com"] },
};

export function hostMatches(key: LinkKey, url: string): boolean {
  const host = hostOf(url);
  if (!host) return true; // the URL validator reports malformed input
  return LINK_HOSTS[key].hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

/* ── mailto round trip ───────────────────────────────── */

/**
 * The DB stores `mailto:address?subject=…`. The editor shows just the
 * address and keeps the query (`?subject=…`) aside so saving puts it back.
 */
export function parseMailto(stored: string | null | undefined): { address: string; query: string } {
  const raw = (stored ?? "").trim().replace(/^mailto:/i, "");
  const q = raw.indexOf("?");
  return q === -1 ? { address: raw, query: "" } : { address: raw.slice(0, q), query: raw.slice(q) };
}

export function toMailto(address: string, query: string): string {
  // Someone may paste a full mailto: link into the field; honour its query.
  const parsed = parseMailto(address);
  const addr = parsed.address.trim();
  if (!addr) return "";
  return `mailto:${addr}${parsed.query || query}`;
}

/* ── Form ─────────────────────────────────────────────── */

export const ABOUT_MAX = 500;

const emailField = z
  .string()
  .trim()
  .refine((v) => {
    const addr = parseMailto(v).address;
    return addr === "" || z.string().email().safeParse(addr).success;
  }, "common.validation.email");

export const profileSchema = z.object({
  about_en: cmsSchema.optionalText(ABOUT_MAX),
  about_ar: cmsSchema.optionalText(ABOUT_MAX),
  email: emailField,
  /** Not rendered: the `?subject=…` part of the stored mailto link. */
  email_query: z.string(),
  linkedin_url: cmsSchema.optionalUrl(),
  github_url: cmsSchema.optionalUrl(),
  x_url: cmsSchema.optionalUrl(),
  resume_url: cmsSchema.optionalUrl(),
});

export type ProfileValues = z.infer<typeof profileSchema>;

export function toValues(row: ProfileSettings | null | undefined): ProfileValues {
  const { address, query } = parseMailto(row?.email);
  return {
    about_en: row?.about_en ?? "",
    about_ar: row?.about_ar ?? "",
    email: address,
    email_query: query,
    linkedin_url: row?.linkedin_url ?? "",
    github_url: row?.github_url ?? "",
    x_url: row?.x_url ?? "",
    resume_url: row?.resume_url ?? "",
  };
}

export function toPayload(v: ProfileValues): ProfileSettings {
  return {
    resume_url: v.resume_url.trim(),
    linkedin_url: v.linkedin_url.trim(),
    github_url: v.github_url.trim(),
    x_url: v.x_url.trim(),
    email: toMailto(v.email, v.email_query),
    about_en: v.about_en.trim() || null,
    about_ar: v.about_ar.trim() || null,
  };
}

/** Uploads are renamed `<Date.now()>-<random>.<ext>`; recover the date. */
export function uploadedAt(url: string): Date | null {
  const m = /\/(\d{13})-[a-z0-9]+\.[a-z0-9]+(?:\?.*)?$/i.exec(url);
  if (!m) return null;
  const d = new Date(Number(m[1]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fileNameOf(url: string): string {
  try {
    const path = new URL(url).pathname;
    return decodeURIComponent(path.slice(path.lastIndexOf("/") + 1)) || url;
  } catch {
    return url;
  }
}
