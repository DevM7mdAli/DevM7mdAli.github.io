import { useLayoutEffect, type ReactNode } from "react";
import { DirectionProvider } from "@radix-ui/react-direction";
import cssText from "../manage.css?inline";
import "../i18n";
import { useUIStore } from "@/stores/uiStore";
import { TooltipProvider } from "@/manage/ui/tooltip";
import { Toaster } from "@/manage/ui/sonner";
import { ConfirmProvider } from "@/manage/components/ConfirmDialog";

const STYLE_ID = "cms-stylesheet";
let mounted = 0;

/**
 * The CMS stylesheet is bundled as a string and lives in <head> only while a
 * /manage screen is mounted. Leaving the CMS for the public site in the same
 * tab (back button, a plain link) removes it again, so the landing page can
 * never be restyled by admin utilities. `html[data-cms]` scopes the few
 * global rules in manage.css (grain off, scrollbars, reduced motion).
 */
function useCmsStylesheet() {
  useLayoutEffect(() => {
    mounted += 1;
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    // Re-assigned every mount so Vite HMR picks up CSS edits.
    el.textContent = cssText;
    document.documentElement.setAttribute("data-cms", "");
    return () => {
      mounted -= 1;
      if (mounted > 0) return;
      document.getElementById(STYLE_ID)?.remove();
      document.documentElement.removeAttribute("data-cms");
    };
  }, []);
}

/**
 * Providers every CMS screen needs (layout and login alike): stylesheet,
 * Radix direction (Radix does not read document.dir by itself), tooltip
 * timing, the confirm() dialog host and the toaster.
 */
export function CmsRoot({ children }: { children: ReactNode }) {
  useCmsStylesheet();
  const lang = useUIStore((s) => s.lang);
  const dir = lang === "ar" ? "rtl" : "ltr";
  return (
    <DirectionProvider dir={dir}>
      <TooltipProvider delayDuration={350} skipDelayDuration={150}>
        <ConfirmProvider>
          <div className="cms-root min-h-dvh bg-background text-foreground">{children}</div>
          <Toaster />
        </ConfirmProvider>
      </TooltipProvider>
    </DirectionProvider>
  );
}
