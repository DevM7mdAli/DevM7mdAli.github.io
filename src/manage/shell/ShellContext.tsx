import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isModKey, isTypingTarget } from "@/manage/lib/platform";

type ShellState = {
  /** Desktop sidebar collapsed to an icon rail. Persisted. */
  collapsed: boolean;
  toggleCollapsed: () => void;
  /** Mobile navigation sheet. */
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  /** Command palette. */
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  /** Overrides the last breadcrumb (e.g. the record's title). */
  crumbLabel: string | null;
  setCrumbLabel: (label: string | null) => void;
};

const ShellContext = createContext<ShellState | null>(null);
const COLLAPSED_KEY = "cms-sidebar-collapsed";

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside the /manage layout");
  return ctx;
}

/**
 * Replace the last breadcrumb with a record's name while this screen is
 * mounted:  usePageCrumb(project?.title_en)
 */
export function usePageCrumb(label: string | null | undefined) {
  const { setCrumbLabel } = useShell();
  useEffect(() => {
    setCrumbLabel(label || null);
    return () => setCrumbLabel(null);
  }, [label, setCrumbLabel]);
}

export function ShellProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [crumbLabel, setCrumbLabel] = useState<string | null>(null);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* private mode */
      }
      return next;
    });
  }, []);

  // ⌘K / Ctrl+K: palette (works even while typing). ⌘B / Ctrl+B: sidebar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isModKey(e) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (key === "b" && !isTypingTarget(e.target)) {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  const value = useMemo(
    () => ({
      collapsed,
      toggleCollapsed,
      mobileNavOpen,
      setMobileNavOpen,
      paletteOpen,
      setPaletteOpen,
      crumbLabel,
      setCrumbLabel,
    }),
    [collapsed, toggleCollapsed, mobileNavOpen, paletteOpen, crumbLabel],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}
