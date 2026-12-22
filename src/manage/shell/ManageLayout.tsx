import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/manage/ui/skeleton";
import { CmsRoot } from "./CmsRoot";
import { RequireSession } from "./session";
import { ShellProvider } from "./ShellContext";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { CommandPalette } from "./CommandPalette";

/** Shown inside the shell while a screen's chunk loads. */
function PageFallback() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8" aria-busy>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-4 h-7 w-56" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <Skeleton className="mt-8 h-64 w-full rounded-panel" />
    </div>
  );
}

function SkipLink() {
  const { t } = useTranslation("cms");
  return (
    <a
      href="#cms-main"
      className="sr-only z-overlay rounded-control bg-foreground px-3 py-2 text-13 font-medium text-background focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
    >
      {t("common.shell.skipToContent")}
    </a>
  );
}

/** New screen, new scroll position. */
function useScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
}

function Shell() {
  useScrollReset();
  return (
    <ShellProvider>
      <SkipLink />
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main id="cms-main" tabIndex={-1} className="flex-1 outline-none">
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      <CommandPalette />
    </ShellProvider>
  );
}

/** Element of the `/manage` route: providers → auth guard → shell. */
export default function ManageLayout() {
  return (
    <CmsRoot>
      <RequireSession>
        <Shell />
      </RequireSession>
    </CmsRoot>
  );
}
