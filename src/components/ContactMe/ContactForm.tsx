import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, ValidationError } from "@formspree/react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { FaGithub, FaLinkedin, FaArrowRight, FaCheck } from "react-icons/fa";
import { FaSquareXTwitter } from "react-icons/fa6";
import { FiArrowUpRight, FiCopy, FiCheck, FiAlertCircle } from "react-icons/fi";
import { Reveal } from "../../motion/Reveal";
import { EASE_OUT, STAGGER } from "../../motion/tokens";
import SectionHeader from "../SectionHeader";
import { useProfile } from "../../hooks/useProfile";
import "./contact.css";

type ContactFormData = {
  email: string;
  message: string;
};

type CopyState = "idle" | "copied" | "failed";

/** "mailto:a@b.c?subject=x" -> "a@b.c" */
function addressFrom(mailto: string) {
  return mailto.replace(/^mailto:/i, "").split("?")[0];
}

/** Last path segment of a profile URL, as a readable handle. */
function handleFrom(url: string) {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return parts.length ? `/${parts[parts.length - 1]}` : new URL(url).hostname;
  } catch {
    return url;
  }
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older Safari and insecure origins: fall back to a selected textarea.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

function useCopy(text: string) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await writeClipboard(text);
    setState(ok ? "copied" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2400);
  };
  return { state, copy };
}

const fade = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.25, ease: EASE_OUT },
};

export default function ContactForm() {
  const [state, handleSubmit, reset] = useForm<ContactFormData>("mnnavlzy");
  const { t } = useTranslation();
  const profile = useProfile();
  const address = addressFrom(profile.Email);
  const [local, domain] = address.split("@");
  const { state: copyState, copy } = useCopy(address);
  // Move focus to the confirmation as it mounts (after the form's exit), so
  // keyboard and screen-reader users land on it rather than on a submit
  // button that no longer exists.
  // Stable identity, so it fires once on mount and not on every re-render.
  const focusOnMount = useCallback((el: HTMLHeadingElement | null) => el?.focus({ preventScroll: true }), []);

  const emailErrors = state.errors?.getFieldErrors("email") ?? [];
  const messageErrors = state.errors?.getFieldErrors("message") ?? [];
  const formErrors = state.errors?.getFormErrors() ?? [];

  const channels = [
    { href: profile.linkedLink, Icon: FaLinkedin, label: "LinkedIn" },
    { href: profile.GitHubLink, Icon: FaGithub, label: "GitHub" },
    { href: profile.XLink, Icon: FaSquareXTwitter, label: "X / Twitter" },
  ];

  return (
    <section id="contact" className="w-full">
      {/* The anchor stays put; only the content rises in, so nav jumps measure
          the real position even before the reveal has played. */}
      <div className="flex flex-col gap-14 sm:gap-20">
        <SectionHeader
          index="05"
          label={t("contact.label")}
          title={t("contact.title")}
          titleMuted={t("contact.titleMuted")}
          subtitle={t("contact.intro")}
        />

        {/* The closing moment: the address itself, as big as the headline. */}
        <Reveal className="flex flex-col gap-5">
          <p className="section-label flex items-center gap-3">
            <span
              aria-hidden
              className="w-2 h-2 rounded-full"
              style={{ background: "var(--color-signal)", boxShadow: "0 0 0 4px var(--color-signal-soft)" }}
            />
            {t("contact.emailLabel")}
          </p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-5 sm:gap-8">
            <a href={profile.Email} className="contact-email self-start" dir="ltr">
              {/* A soft break before "@" lets a long address wrap cleanly on
                  phones instead of splitting at an arbitrary letter. */}
              {local}
              {domain && (
                <>
                  <wbr />@{domain}
                </>
              )}
              <FiArrowUpRight className="contact-email-arrow" aria-hidden strokeWidth={2.25} />
            </a>
            <button
              type="button"
              onClick={copy}
              data-state={copyState}
              className="contact-copy btn-ghost self-start sm:self-auto sm:mb-2 inline-flex items-center gap-2 h-11 px-5 rounded-full text-sm font-semibold"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={copyState === "copied" ? "on" : "off"} className="flex" {...fade}>
                  {copyState === "copied" ? <FiCheck size={15} aria-hidden /> : <FiCopy size={15} aria-hidden />}
                </motion.span>
              </AnimatePresence>
              {/* Both labels share one grid cell, so the pill never resizes. */}
              <span className="inline-grid">
                <span
                  className="col-start-1 row-start-1 transition-opacity duration-200"
                  style={{ opacity: copyState === "copied" ? 0 : 1 }}
                  aria-hidden={copyState === "copied"}
                >
                  {t("contact.copy")}
                </span>
                <span
                  className="col-start-1 row-start-1 transition-opacity duration-200"
                  style={{ opacity: copyState === "copied" ? 1 : 0 }}
                  aria-hidden={copyState !== "copied"}
                >
                  {t("contact.copied")}
                </span>
              </span>
            </button>
          </div>
          {/* Announced once per press; the visual swap above is decoration. */}
          <p className="sr-only" role="status" aria-live="polite">
            {copyState === "copied" ? t("contact.copiedAnnounce") : ""}
          </p>
          {copyState === "failed" && (
            <p className="text-sm" role="alert" style={{ color: "var(--color-muted)" }}>
              {t("contact.copyFailed")}
            </p>
          )}
        </Reveal>

        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Direct channels */}
          <Reveal className="lg:col-span-4 flex flex-col gap-5" delay={STAGGER}>
            <p className="section-label">{t("contact.directTitle")}</p>
            <ul className="flex flex-col" style={{ borderTop: "1px solid var(--color-border)" }}>
              {channels.map(({ href, Icon, label }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="contact-channel">
                    <Icon size={17} aria-hidden style={{ flexShrink: 0 }} />
                    <span className="text-sm font-semibold">{label}</span>
                    <span
                      className="flex-1 min-w-0 truncate text-xs text-end"
                      dir="ltr"
                      style={{ color: "var(--color-muted)", fontFamily: "var(--font-mono)" }}
                    >
                      {handleFrom(href)}
                    </span>
                    <FiArrowUpRight size={16} className="contact-channel-arrow shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </Reveal>

          {/* Form */}
          <Reveal className="lg:col-span-8" delay={STAGGER * 2}>
            <div className="contact-card p-6 sm:p-9">
              <AnimatePresence mode="wait" initial={false}>
                {state.succeeded ? (
                  <motion.div
                    key="done"
                    className="relative flex flex-col items-start gap-5 py-6 sm:py-10"
                    role="status"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.6, ease: EASE_OUT }}
                  >
                    <motion.span
                      className="contact-success-dot"
                      initial={{ scale: 0.4 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", duration: 0.7, bounce: 0.35, delay: 0.1 }}
                    >
                      <FaCheck size={18} aria-hidden />
                    </motion.span>
                    <h3
                      ref={focusOnMount}
                      tabIndex={-1}
                      className="text-3xl sm:text-4xl font-semibold outline-none"
                      style={{ fontFamily: "var(--font-display)", letterSpacing: "calc(-0.02em * var(--tracking-scale))" }}
                    >
                      {t("contact.received")}
                    </h3>
                    <p style={{ color: "var(--color-muted)" }}>{t("contact.backSoon")}</p>
                    <button
                      type="button"
                      onClick={reset}
                      className="btn-ghost inline-flex items-center gap-2 h-11 px-5 rounded-full text-sm font-semibold mt-2"
                    >
                      {t("contact.sendAnother")}
                    </button>
                  </motion.div>
                ) : (
                  <motion.form
                    key="form"
                    onSubmit={handleSubmit}
                    className="relative flex flex-col gap-6"
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.3, ease: EASE_OUT }}
                    aria-describedby={formErrors.length ? "contact-form-error" : undefined}
                  >
                    <h3
                      className="text-xl sm:text-2xl font-semibold"
                      style={{ fontFamily: "var(--font-display)", letterSpacing: "calc(-0.015em * var(--tracking-scale))" }}
                    >
                      {t("contact.formTitle")}
                    </h3>

                    <div className="flex flex-col gap-2">
                      <label htmlFor="contact-email" className="contact-label">
                        <span className="contact-label-index" aria-hidden>01</span>
                        {t("contact.email")}
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        name="email"
                        autoComplete="email"
                        placeholder={t("contact.placeholder.email")}
                        className="form-input"
                        aria-invalid={emailErrors.length > 0 || undefined}
                        aria-describedby={emailErrors.length ? "contact-email-error" : undefined}
                      />
                      <ValidationError
                        id="contact-email-error"
                        prefix="Email"
                        field="email"
                        errors={state.errors}
                        className="contact-error"
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label htmlFor="contact-message" className="contact-label">
                        <span className="contact-label-index" aria-hidden>02</span>
                        {t("contact.message")}
                      </label>
                      <textarea
                        id="contact-message"
                        name="message"
                        rows={5}
                        placeholder={t("contact.placeholder.message")}
                        className="form-input resize-none"
                        aria-invalid={messageErrors.length > 0 || undefined}
                        aria-describedby={messageErrors.length ? "contact-message-error" : undefined}
                      />
                      <ValidationError
                        id="contact-message-error"
                        prefix="Message"
                        field="message"
                        errors={state.errors}
                        className="contact-error"
                      />
                    </div>

                    {formErrors.length > 0 && (
                      <div id="contact-form-error" className="contact-banner" role="alert">
                        <FiAlertCircle size={16} aria-hidden className="shrink-0 mt-0.5" />
                        <span>{t("contact.formError")}</span>
                      </div>
                    )}

                    <div className="flex sm:justify-end pt-1">
                      <button
                        type="submit"
                        disabled={state.submitting}
                        aria-busy={state.submitting || undefined}
                        className="btn-signal group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 ps-6 pe-5 rounded-full text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {state.submitting ? (
                          <>
                            <span
                              aria-hidden
                              className="w-4 h-4 rounded-full border-2 animate-spin"
                              style={{ borderColor: "var(--color-on-signal)", borderTopColor: "transparent" }}
                            />
                            {t("contact.sending")}
                          </>
                        ) : (
                          <>
                            {t("contact.submit")}
                            <span className="flex rtl:-scale-x-100">
                              <FaArrowRight
                                size={12}
                                aria-hidden
                                className="transition-transform duration-300 motion-safe:group-hover:translate-x-1"
                              />
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
