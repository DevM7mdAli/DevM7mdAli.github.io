import { useEffect, useState } from "react";
import { useWatch, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";
// The landing's own brand icons (react-icons/fa), not Lucide: this panel is
// a likeness of the hero, so it uses exactly what the hero renders.
import { FaArrowRight, FaGithub, FaLinkedin } from "react-icons/fa";
import { FaSquareXTwitter } from "react-icons/fa6";
import { FiArrowUpRight } from "react-icons/fi";
import { MdEmail } from "react-icons/md";
import { cn } from "@/manage/lib/cn";
import { PROFILE_DEFAULTS, parseMailto, toMailto, type ProfileValues } from "./model";

type Lang = "en" | "ar";

/**
 * A lightweight, faithful stand-in for the hero's copy block and the contact
 * section's address, driven by the unsaved form values with the same
 * fallbacks `useProfile()` applies. The real AboutCard is a full-viewport
 * animated section (scroll transforms, the commit-line SVG), so it isn't
 * embedded; this uses the same tokens, type and landing button classes.
 */
export function HeroPreview() {
  const { t, i18n } = useTranslation("cms");
  const [lang, setLang] = useState<Lang>(i18n.language === "ar" ? "ar" : "en");
  // Follows the UI language; the EN/AR toggle overrides it until the next switch.
  useEffect(() => setLang(i18n.language === "ar" ? "ar" : "en"), [i18n.language]);
  const site = i18n.getFixedT(lang);
  const dir = lang === "ar" ? "rtl" : "ltr";
  // rtl: variants follow the page, not this panel's own dir, so flip by hand.
  const flip = lang === "ar" ? "-scale-x-100" : undefined;
  const { control } = useFormContext<ProfileValues>();
  const v = useWatch({ control }) as Partial<ProfileValues>;

  const pick = (value: string | undefined, fallback: string) => {
    const s = (value ?? "").trim();
    return { href: s || fallback, isDefault: !s };
  };
  const mail = toMailto(v.email ?? "", v.email_query ?? "");
  const email = pick(mail, PROFILE_DEFAULTS.email);
  const resume = pick(v.resume_url, PROFILE_DEFAULTS.resume_url);
  const custom = (lang === "ar" ? v.about_ar : v.about_en)?.trim();
  const bio = custom || site("about.body");

  const socials = [
    { key: "github", ...pick(v.github_url, PROFILE_DEFAULTS.github_url), Icon: FaGithub, label: "GitHub" },
    { key: "linkedin", ...pick(v.linkedin_url, PROFILE_DEFAULTS.linkedin_url), Icon: FaLinkedin, label: "LinkedIn" },
    { key: "x", ...pick(v.x_url, PROFILE_DEFAULTS.x_url), Icon: FaSquareXTwitter, label: "X / Twitter" },
    { key: "email", ...email, Icon: MdEmail, label: "Email" },
  ];

  const defaults = [
    !custom && t("profile.preview.bioDefault"),
    resume.isDefault && t("profile.sections.resume"),
    ...socials.filter((s) => s.isDefault).map((s) => (s.key === "email" ? t("profile.fields.email") : s.label)),
  ].filter(Boolean) as string[];

  const address = parseMailto(email.href).address;
  const [local, domain] = address.split("@");

  return (
    <div className="flex flex-col overflow-hidden rounded-panel border border-border bg-background shadow-panel">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <span className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2 rounded-full bg-foreground/15" />
          <span className="size-2 rounded-full bg-foreground/15" />
          <span className="size-2 rounded-full bg-foreground/15" />
        </span>
        <div role="group" aria-label={t("profile.preview.languageLabel")} className="flex rounded-chip border border-border p-0.5">
          {(["en", "ar"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={cn(
                "rounded-[4px] px-2 py-0.5 font-mono text-2xs text-muted-foreground transition-colors hover:text-foreground",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                lang === l && "bg-selected text-foreground",
              )}
            >
              <span aria-hidden className="uppercase">{l}</span>
              <span className="sr-only">{t(`common.form.bilingual.${l}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div dir={dir} lang={lang} className="relative flex flex-col gap-5 overflow-hidden p-5">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-24 end-[-30%] size-72 rounded-full"
          style={{ background: "radial-gradient(circle, var(--color-signal-soft) 0%, transparent 65%)" }}
        />
        <p className="cms-label relative flex items-center gap-2">
          <span aria-hidden className="size-1.5 rounded-full bg-primary" />
          <span className="truncate">{site("about.eyebrow")}</span>
        </p>
        <p className="relative font-display text-[1.75rem] font-semibold leading-[1.05] tracking-[calc(-0.03em*var(--tracking-scale))] text-foreground">
          {site("about.name")}
        </p>
        <p className={cn("relative whitespace-pre-line text-13 leading-relaxed text-muted-foreground", lang === "ar" && "text-sm leading-loose")}>{bio}</p>

        <div className="relative flex flex-wrap items-center gap-2">
          <span aria-hidden className="btn-signal inline-flex h-8 items-center gap-2 rounded-full pe-3 ps-4 text-xs font-semibold">
            {site("about.ctaWork")}
            <span className={cn("flex", flip)}>
              <FaArrowRight size={9} />
            </span>
          </span>
          <a
            href={resume.href}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost inline-flex h-8 items-center gap-1 rounded-full px-3.5 text-xs font-semibold"
          >
            {site("about.resume")}
            <FiArrowUpRight size={12} className={flip} />
            <span className="sr-only"> {t("profile.preview.opensInNewTab")}</span>
          </a>
          <div className="flex items-center">
            {socials.map(({ key, href, Icon, label, isDefault }) => (
              <a
                key={key}
                href={href}
                target={href.startsWith("mailto") ? undefined : "_blank"}
                rel="noopener noreferrer"
                aria-label={label}
                title={href}
                className={cn("hero-social relative flex size-8 items-center justify-center rounded-full", isDefault && "opacity-60")}
              >
                <Icon size={14} />
              </a>
            ))}
          </div>
        </div>
      </div>

      <div dir={dir} lang={lang} className="flex flex-col gap-2 border-t border-dashed border-border px-5 py-4">
        <span className="cms-label">{t("profile.preview.contact")}</span>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <span aria-hidden className="size-1.5 rounded-full bg-primary" />
          {site("contact.emailLabel")}
        </p>
        <a
          href={email.href}
          dir="ltr"
          className="w-fit max-w-full break-words font-display text-lg font-medium leading-tight tracking-[calc(-0.02em*var(--tracking-scale))] text-foreground underline-offset-4 hover:underline [overflow-wrap:anywhere]"
        >
          {local}
          {domain && (
            <>
              <wbr />@{domain}
            </>
          )}
          <FiArrowUpRight className="ms-1 inline size-4 align-[-0.1em]" aria-hidden />
        </a>
      </div>

      {defaults.length > 0 && (
        <p className="border-t border-border bg-surface-2/30 px-5 py-2.5 text-2xs leading-4 text-muted-foreground">
          {t("profile.preview.defaults", { fields: defaults.join(i18n.language === "ar" ? "، " : ", ") })}
        </p>
      )}
    </div>
  );
}
