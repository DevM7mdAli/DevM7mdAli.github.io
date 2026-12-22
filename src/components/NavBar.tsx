import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { useUIStore } from "../stores/uiStore";
import { FaSun, FaMoon } from "react-icons/fa";
import { EASE_OUT } from "../motion/tokens";

const SECTIONS = ["AboutMe", "Skills", "experience", "projects", "contact"] as const;
type SectionId = (typeof SECTIONS)[number];

/**
 * On the homepage a plain hash link is enough (Lenis glides to it). Off it, a
 * router Link keeps the SPA alive instead of reloading the whole site, and
 * HolderElement scrolls to the hash once the homepage has rendered. Declared
 * at module level so its identity is stable across renders.
 */
function SectionLink({
  id,
  onHome,
  ...rest
}: { id: SectionId; onHome: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return onHome ? <a href={`#${id}`} {...rest} /> : <Link to={{ pathname: "/", hash: id }} {...rest} />;
}

const PILL_SPRING = { type: "spring", duration: 0.7, bounce: 0.14 } as const;

/** Which homepage section sits under the middle of the viewport. */
function useActiveSection(enabled: boolean) {
  const [active, setActive] = useState<SectionId | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const els = SECTIONS.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id as SectionId);
      },
      // A thin band across the middle: exactly one section crosses it at a time.
      { rootMargin: "-45% 0px -54% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [enabled]);
  return active;
}

export default function NavBar() {
  const [openNav, setOpenNav] = useState(false);
  const [compact, setCompact] = useState(false);
  const { t, i18n } = useTranslation();
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const lang = useUIStore((s) => s.lang);
  const setLang = useUIStore((s) => s.setLang);
  const menuRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const onHome = pathname === "/";
  const active = useActiveSection(onHome);

  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => setCompact(y > 48));

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpenNav(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!openNav) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenNav(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenNav(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", onKey);
    };
  }, [openNav]);

  const labels: Record<SectionId, string> = {
    AboutMe: t("nav.about"),
    Skills: t("nav.skills"),
    experience: t("nav.experience"),
    projects: t("nav.projects"),
    contact: t("nav.contact"),
  };

  const handleLangToggle = () => {
    const next = lang === "en" ? "ar" : "en";
    setLang(next);
    i18n.changeLanguage(next);
    document.dir = next === "ar" ? "rtl" : "ltr";
  };

  return (
    <header className="fixed inset-x-0 top-0 z-40 flex justify-center px-3 pointer-events-none">
      <motion.nav
        ref={menuRef}
        aria-label={t("nav.primary")}
        className={`nav-shell pointer-events-auto relative w-full ${compact ? "is-compact" : ""}`}
        initial={{ opacity: 0, y: -16 }}
        animate={{
          opacity: 1,
          y: 0,
          maxWidth: compact ? 840 : 1280,
          marginTop: compact ? 12 : 0,
        }}
        transition={{ ...PILL_SPRING, opacity: { duration: 0.6, ease: EASE_OUT } }}
      >
        <div
          className="flex items-center justify-between gap-4 transition-[padding] duration-500"
          style={{
            padding: compact ? "6px 8px 6px 10px" : "16px 12px",
            transitionTimingFunction: "var(--ease-out)",
          }}
        >
          <SectionLink onHome={onHome} id="AboutMe" className="flex items-center flex-shrink-0" aria-label={t("nav.home")}>
            <img
              src="/DMA.png"
              alt=""
              className="logo-themable object-contain transition-all duration-500"
              style={{ width: compact ? 34 : 48, height: compact ? 34 : 48 }}
            />
          </SectionLink>

          <ul className="hidden lg:flex items-center gap-1">
            {SECTIONS.map((id) => {
              const isActive = onHome && active === id;
              return (
                <li key={id} className="relative">
                  {isActive && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-full transition-colors duration-300"
                      style={{ background: "var(--color-surface-2)" }}
                      transition={PILL_SPRING}
                    />
                  )}
                  <SectionLink
                    onHome={onHome}
                    id={id}
                    aria-current={isActive ? "location" : undefined}
                    className="nav-pill-link relative block px-4 py-2 text-sm font-medium"
                    data-active={isActive || undefined}
                  >
                    {labels[id]}
                  </SectionLink>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t("nav.themeToLight") : t("nav.themeToDark")}
              className="nav-icon-btn w-9 h-9 flex items-center justify-center rounded-full"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                  className="flex"
                >
                  {theme === "dark" ? <FaSun size={13} /> : <FaMoon size={13} />}
                </motion.span>
              </AnimatePresence>
            </button>
            <button
              aria-label={lang === "en" ? "التبديل إلى العربية" : "Switch to English"}
              className="nav-icon-btn h-9 px-3 rounded-full text-xs font-bold"
              style={{ fontFamily: "var(--font-mono)" }}
              onClick={handleLangToggle}
            >
              {lang === "en" ? "AR" : "EN"}
            </button>

            <button
              ref={toggleRef}
              className="nav-icon-btn lg:hidden flex items-center justify-center w-9 h-9 rounded-full"
              onClick={() => setOpenNav((v) => !v)}
              aria-label={t("nav.menu")}
              aria-expanded={openNav}
              aria-controls="mobile-nav"
            >
              <motion.div animate={openNav ? "open" : "closed"} className="w-4 h-3 flex flex-col justify-between">
                <motion.span
                  className="block h-px w-full rounded"
                  style={{ background: "var(--color-text)" }}
                  variants={{ open: { rotate: 45, y: 5.5 }, closed: { rotate: 0, y: 0 } }}
                  transition={{ duration: 0.22 }}
                />
                <motion.span
                  className="block h-px w-full rounded"
                  style={{ background: "var(--color-text)" }}
                  variants={{ open: { opacity: 0 }, closed: { opacity: 1 } }}
                  transition={{ duration: 0.15 }}
                />
                <motion.span
                  className="block h-px w-full rounded"
                  style={{ background: "var(--color-text)" }}
                  variants={{ open: { rotate: -45, y: -5.5 }, closed: { rotate: 0, y: 0 } }}
                  transition={{ duration: 0.22 }}
                />
              </motion.div>
            </button>
          </div>
        </div>

        <AnimatePresence>
          {openNav && (
            <motion.div
              id="mobile-nav"
              className="nav-sheet lg:hidden absolute inset-x-0 top-full mt-2 rounded-3xl p-2"
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
            >
              <ul className="flex flex-col">
                {SECTIONS.map((id, i) => (
                  <motion.li
                    key={id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i, duration: 0.3, ease: EASE_OUT }}
                  >
                    <SectionLink
                      onHome={onHome}
                      id={id}
                      className="nav-sheet-link flex items-center justify-between px-4 py-3.5 rounded-2xl text-base font-medium"
                      data-active={(onHome && active === id) || undefined}
                      aria-current={onHome && active === id ? "location" : undefined}
                      onClick={() => setOpenNav(false)}
                    >
                      {labels[id]}
                      <span className="text-xs" style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}>
                        0{i + 1}
                      </span>
                    </SectionLink>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>
    </header>
  );
}
