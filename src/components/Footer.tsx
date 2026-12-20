import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FaHeart } from "react-icons/fa";
import { FiArrowUp, FiArrowUpRight } from "react-icons/fi";
import { motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { EASE_OUT } from "../motion/tokens";
import { Reveal } from "../motion/Reveal";
import { getLenis } from "../hooks/useSmoothScroll";
import "./footer.css";

type FooterProps = {
  linkedLink: string;
  GitHubLink: string;
  XLink: string;
  Email: string;
};

const SECTIONS = [
  { id: "AboutMe", key: "nav.about" },
  { id: "Skills", key: "nav.skills" },
  { id: "experience", key: "nav.experience" },
  { id: "projects", key: "nav.projects" },
  { id: "contact", key: "nav.contact" },
] as const;

/**
 * Local time in Al Khobar, re-rendered once a minute (aligned to the minute
 * boundary) rather than every second: the footer shows HH:MM, so a ticking
 * second timer would only burn renders.
 */
function useRiyadhTime() {
  const fmt = useMemo(
    () =>
      new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Riyadh",
      }),
    [],
  );
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let interval: number | undefined;
    const timeout = window.setTimeout(
      () => {
        setNow(new Date());
        interval = window.setInterval(() => setNow(new Date()), 60_000);
      },
      60_000 - (Date.now() % 60_000) + 50,
    );
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, []);
  const [hh, mm] = fmt.format(now).split(":");
  return { hh, mm };
}

function useNarrow() {
  const query = "(max-width: 539px)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

/**
 * Sizes an inline-block, nowrap element so its widest line exactly fills its
 * parent. Measured rather than guessed in vw because the two locales set the
 * name in different faces with very different widths.
 */
function useFitText<T extends HTMLElement>(deps: unknown[]) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    let lastWidth = -1;
    const fit = (force = false) => {
      const avail = box.clientWidth;
      if (!force && avail === lastWidth) return;
      lastWidth = avail;
      el.style.fontSize = "100px";
      const natural = el.getBoundingClientRect().width;
      if (natural > 0) el.style.fontSize = `${Math.floor(((100 * avail) / natural) * 100) / 100}px`;
    };
    fit(true);
    const ro = new ResizeObserver(() => fit());
    ro.observe(box);
    // Web fonts swap in after first paint and change the measurement.
    document.fonts?.ready.then(() => fit(true));
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export default function Footer({ linkedLink, GitHubLink, XLink, Email }: FooterProps) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const onHome = pathname === "/";
  const reduce = useReducedMotion();
  const narrow = useNarrow();
  const { hh, mm } = useRiyadhTime();

  const name = t("about.name");
  const [first, ...rest] = name.split(" ");
  const wordmarkRef = useFitText<HTMLSpanElement>([name, narrow, i18n.language]);

  const socials = [
    { href: GitHubLink, label: "GitHub" },
    { href: linkedLink, label: "LinkedIn" },
    { href: XLink, label: "X / Twitter" },
    { href: Email, label: "Email" },
  ];

  const toTop = () => {
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(0, { immediate: !!reduce });
    else window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <footer className="site-footer w-full mt-8">
      <div className="relative max-w-7xl mx-auto px-6 sm:px-10 lg:px-16 pt-16 sm:pt-24">
        <Reveal className="grid gap-12 grid-cols-2 md:grid-cols-12 md:gap-8">
          {/* Where and when: the one live detail on the page. */}
          <div className="col-span-2 md:col-span-5 flex flex-col items-start gap-8">
            <p className="footer-clock flex items-center gap-2.5">
              <span className="relative flex w-1.5 h-1.5" aria-hidden>
                <span className="absolute inset-0 rounded-full animate-ping opacity-60" style={{ background: "var(--color-signal)" }} />
                <span className="relative w-1.5 h-1.5 rounded-full" style={{ background: "var(--color-signal)" }} />
              </span>
              <span>{t("footer.city")}</span>
              <span aria-hidden style={{ opacity: 0.5 }}>·</span>
              <span>{t("footer.localTime")}</span>
              <time dateTime={`${hh}:${mm}`} dir="ltr" style={{ color: "var(--color-text)" }}>
                {hh}
                <span className="footer-clock-colon">:</span>
                {mm}
              </time>
            </p>

            <button type="button" onClick={toTop} className="footer-top">
              <span className="footer-top-dot">
                <FiArrowUp size={17} className="footer-top-arrow" aria-hidden />
              </span>
              {t("footer.backToTop")}
            </button>
          </div>

          <nav className="md:col-span-3 md:col-start-7" aria-label={t("footer.index")}>
            <p className="section-label footer-heading">{t("footer.index")}</p>
            <ul className="flex flex-col">
              {SECTIONS.map(({ id, key }) => (
                <li key={id}>
                  {onHome ? (
                    <a href={`#${id}`} className="footer-link">
                      {t(key)}
                    </a>
                  ) : (
                    <Link to={{ pathname: "/", hash: id }} className="footer-link">
                      {t(key)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:col-span-3">
            <p className="section-label footer-heading">{t("footer.elsewhere")}</p>
            <ul className="flex flex-col">
              {socials.map(({ href, label }) => (
                <li key={label}>
                  <a
                    href={href}
                    target={href.startsWith("mailto") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="footer-link"
                  >
                    {label}
                    <FiArrowUpRight size={14} className="footer-link-arrow" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>

      {/* The wordmark: decorative (the copyright below carries the name for
          assistive tech), fitted edge to edge, rising out of a mask. */}
      <div className="relative px-4 sm:px-6 mt-16 sm:mt-24" aria-hidden>
        <motion.div
          className="footer-wordmark-mask"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "0px 0px -10% 0px" }}
        >
          <span ref={wordmarkRef} className="footer-wordmark">
            <motion.span
              className="inline-block"
              variants={{ hidden: { y: "100%" }, visible: { y: "0%" } }}
              transition={{ duration: 1.1, ease: EASE_OUT }}
            >
              {first}
              {narrow ? <br /> : " "}
              {rest.join(" ")}
              <span className="footer-wordmark-dot" />
            </motion.span>
          </span>
        </motion.div>
      </div>

      <div className="relative max-w-7xl mx-auto px-6 sm:px-10 lg:px-16">
        <div
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-6"
          style={{ borderTop: "1px solid var(--color-border)" }}
        >
          <p className="text-xs" style={{ color: "var(--color-muted)", fontFamily: "var(--font-mono)" }}>
            {t("footer.copyright", { year: new Date().getFullYear() })}
          </p>
          <p
            className="text-xs flex items-center gap-1.5"
            style={{ color: "var(--color-muted)", fontFamily: "var(--font-mono)" }}
          >
            <span>{t("footer.built")}</span>
            <FaHeart size={10} aria-label="love" style={{ color: "var(--color-signal)" }} />
          </p>
        </div>
      </div>
    </footer>
  );
}
