import Cursor from "./Cursor";
import { ReactNode, useLayoutEffect } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FaArrowLeft } from "react-icons/fa";
import NavBar from "./NavBar";
import Footer from "./Footer";
import { useProfile } from "../hooks/useProfile";
import { getLenis, useSmoothScroll } from "../hooks/useSmoothScroll";

type Props = {
  children: ReactNode;
  /** Optional breadcrumb shown above the content. */
  backTo?: string;
  backLabel?: string;
  /** Children run edge to edge and bring their own gutters (`dt-wrap`). */
  wide?: boolean;
};

/** A newly opened page starts at its top; back/forward keep their place. */
function useScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type === "POP") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    getLenis()?.scrollTo(0, { immediate: true, force: true });
  }, [pathname, type]);
}

/** Chrome shared by every standalone route: nav, container, footer. */
export default function PageShell({ children, backTo, backLabel, wide = false }: Props) {
  const profile = useProfile();
  useSmoothScroll();
  useScrollToTop();
  const { i18n } = useTranslation();
  const isRtl = i18n.language === "ar";

  return (
    <div
      className="flex flex-col min-h-screen"
      style={{
        fontFamily: "var(--font-body)",
        background: "var(--color-bg)",
        color: "var(--color-text)",
      }}
    >
      <Cursor />
      <NavBar />

      <main
        className={
          wide
            ? "flex-1 w-full pt-24 pb-5"
            : "flex-1 w-full px-6 sm:px-10 lg:px-16 max-w-5xl mx-auto pt-28 pb-24 flex flex-col gap-10"
        }
      >
        {backTo && !wide && (
          <Link
            to={backTo}
            className="flex items-center gap-2 text-xs font-semibold tracking-wide self-start transition-colors"
            style={{ color: "var(--color-muted)" }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--color-text)")}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--color-muted)")}
          >
            <FaArrowLeft size={11} style={{ transform: isRtl ? "scaleX(-1)" : undefined }} />
            <span>{backLabel}</span>
          </Link>
        )}
        {children}
      </main>

      <Footer
        linkedLink={profile.linkedLink}
        GitHubLink={profile.GitHubLink}
        XLink={profile.XLink}
        Email={profile.Email}
      />
    </div>
  );
}

export function PageSpinner() {
  return (
    <div className="flex justify-center py-24">
      <div
        className="w-9 h-9 rounded-full border-2 border-t-transparent animate-spin"
        style={{ borderColor: "var(--color-muted)" }}
      />
    </div>
  );
}
