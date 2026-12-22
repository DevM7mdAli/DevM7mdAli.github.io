import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useUIStore } from "@/stores/uiStore";

/** Theme + language toggles shared by the top bar, palette and login. */
export function usePreferences() {
  const theme = useUIStore((s) => s.theme);
  const lang = useUIStore((s) => s.lang);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setLang = useUIStore((s) => s.setLang);
  const { i18n } = useTranslation();

  const toggleLang = useCallback(() => {
    const next = lang === "en" ? "ar" : "en";
    setLang(next);
    // RootProviders mirrors these from the store too; doing it here as well
    // means the flip lands in the same frame as the click.
    i18n.changeLanguage(next);
    document.dir = next === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = next;
  }, [lang, setLang, i18n]);

  return { theme, lang, dir: lang === "ar" ? ("rtl" as const) : ("ltr" as const), toggleTheme, toggleLang };
}
