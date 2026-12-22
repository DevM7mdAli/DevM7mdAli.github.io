import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  LuArrowUpRight,
  LuBriefcase,
  LuCornerDownLeft,
  LuFolderKanban,
  LuLanguages,
  LuLogOut,
  LuMoon,
  LuPlus,
  LuSun,
} from "react-icons/lu";
import { fetchAdminExperiences, fetchAdminProjects } from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";
import { Kbd } from "@/manage/ui/kbd";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandSeparator,
  CommandShortcut,
} from "@/manage/ui/command";
import { NAV_ITEMS } from "./nav";
import { useShell } from "./ShellContext";
import { usePreferences } from "./preferences";
import { useSession } from "./session";

/**
 * Every typed word must appear in the item (value or keywords), so "dash"
 * finds "Twitter Delete Dashboard" and nothing that merely contains d…a…s…h.
 * Word-start matches rank above mid-word ones.
 */
function paletteFilter(value: string, search: string, keywords?: string[]) {
  const hay = `${value} ${(keywords ?? []).join(" ")}`.toLocaleLowerCase();
  const words = search.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  let score = 0;
  for (const w of words) {
    const at = hay.indexOf(w);
    if (at === -1) return 0;
    score += at === 0 || /[\s\-_/|]/.test(hay[at - 1]) ? 1 : 0.5;
  }
  return score / words.length;
}

/**
 * ⌘K / Ctrl+K anywhere in /manage. Screens, "new" actions, every project and
 * experience by title (either language), and preferences. Records are only
 * listed once the user types, so the empty palette stays a short menu.
 */
export function CommandPalette() {
  const { t } = useTranslation("cms");
  const navigate = useNavigate();
  const { paletteOpen, setPaletteOpen } = useShell();
  const { theme, lang, toggleTheme, toggleLang } = usePreferences();
  const session = useSession();
  const [search, setSearch] = useState("");
  const searching = search.trim().length > 0;

  const projects = useQuery({
    queryKey: cmsKeys.projects,
    queryFn: fetchAdminProjects,
    enabled: paletteOpen,
    staleTime: 60_000,
  });
  const experiences = useQuery({
    queryKey: cmsKeys.experiences,
    queryFn: fetchAdminExperiences,
    enabled: paletteOpen,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!paletteOpen) setSearch("");
  }, [paletteOpen]);

  /** Close first, then act, so focus returns before the route changes. */
  const run = (action: () => void) => {
    setPaletteOpen(false);
    action();
  };
  const go = (to: string) => run(() => navigate(to));

  const pick = (en?: string | null, ar?: string | null) => (lang === "ar" ? ar || en : en || ar) || "";

  return (
    <CommandDialog
      open={paletteOpen}
      onOpenChange={setPaletteOpen}
      title={t("common.palette.title")}
      description={t("common.palette.description")}
      commandProps={{ filter: paletteFilter }}
    >
      <CommandInput
        value={search}
        onValueChange={setSearch}
        placeholder={t("common.palette.placeholder")}
        trailing={<Kbd className="hidden sm:inline-flex">esc</Kbd>}
      />
      <CommandList>
        <CommandEmpty>{t("common.palette.empty", { query: search })}</CommandEmpty>

        <CommandGroup heading={t("common.palette.groupNavigate")}>
          {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
            <CommandItem key={to} value={t(labelKey)} keywords={[to.replace("/manage", "") || "overview"]} onSelect={() => go(to)}>
              <Icon aria-hidden />
              {t(labelKey)}
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandGroup heading={t("common.palette.groupCreate")}>
          <CommandItem value={t("common.palette.newProject")} keywords={["add", "create", "project"]} onSelect={() => go("/manage/projects/new")}>
            <LuPlus aria-hidden />
            {t("common.palette.newProject")}
          </CommandItem>
          <CommandItem value={t("common.palette.newExperience")} keywords={["add", "create", "job", "role"]} onSelect={() => go("/manage/experience/new")}>
            <LuPlus aria-hidden />
            {t("common.palette.newExperience")}
          </CommandItem>
        </CommandGroup>

        {searching && (
          <>
            {(projects.isLoading || experiences.isLoading) && (
              <CommandLoading>
                <div className="px-2.5 py-2 text-xs text-muted-foreground">{t("common.palette.loading")}</div>
              </CommandLoading>
            )}
            {projects.data && projects.data.length > 0 && (
              <CommandGroup heading={t("common.palette.groupProjects")}>
                {projects.data.map((p) => {
                  const title = pick(p.title_en, p.title_ar) || p.slug;
                  return (
                    <CommandItem
                      key={p.id}
                      value={`${p.title_en ?? ""} ${p.slug}`}
                      keywords={[p.title_en ?? "", p.title_ar ?? "", p.slug]}
                      onSelect={() => go(`/manage/projects/${p.id}`)}
                    >
                      <LuFolderKanban aria-hidden />
                      <span className="truncate">{title}</span>
                      {p.category?.name && (
                        <span className="ms-auto truncate text-xs text-muted-foreground">{p.category.name}</span>
                      )}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {experiences.data && experiences.data.length > 0 && (
              <CommandGroup heading={t("common.palette.groupExperience")}>
                {experiences.data.map((x) => (
                  <CommandItem
                    key={x.id}
                    value={`${x.company_name} ${x.slug}`}
                    keywords={[x.company_name, x.role_en ?? "", x.role_ar ?? ""]}
                    onSelect={() => go(`/manage/experience/${x.id}`)}
                  >
                    <LuBriefcase aria-hidden />
                    <span className="truncate">{x.company_name}</span>
                    <span className="ms-auto truncate text-xs text-muted-foreground">{pick(x.role_en, x.role_ar)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading={t("common.palette.groupPreferences")}>
          <CommandItem value={t("common.palette.toggleTheme")} keywords={["dark", "light", "theme", "mode"]} onSelect={() => run(toggleTheme)}>
            {theme === "dark" ? <LuSun aria-hidden /> : <LuMoon aria-hidden />}
            {t("common.palette.toggleTheme")}
          </CommandItem>
          <CommandItem value={t("common.palette.switchLanguage")} keywords={["language", "arabic", "english", "rtl", "عربي"]} onSelect={() => run(toggleLang)}>
            <LuLanguages aria-hidden />
            {t("common.palette.switchLanguage")}
          </CommandItem>
          <CommandItem value={t("common.palette.viewSite")} keywords={["public", "open", "website"]} onSelect={() => run(() => window.open("/", "_blank", "noopener"))}>
            <LuArrowUpRight className="rtl:-scale-x-100" aria-hidden />
            {t("common.palette.viewSite")}
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading={t("common.palette.groupAccount")}>
          <CommandItem value={t("common.palette.signOut")} keywords={["logout", "log out"]} onSelect={() => run(() => void session.signOut())}>
            <LuLogOut className="rtl:-scale-x-100" aria-hidden />
            {t("common.palette.signOut")}
          </CommandItem>
        </CommandGroup>
      </CommandList>

      <div className="hidden items-center gap-4 border-t border-border px-4 py-2 text-2xs text-muted-foreground sm:flex" aria-hidden>
        <span className="flex items-center gap-1.5">
          <Kbd>
            <LuCornerDownLeft className="size-3" />
          </Kbd>
          {t("common.palette.hintSelect")}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          {t("common.palette.hintNavigate")}
        </span>
        <CommandShortcut className="gap-1.5">
          <Kbd>esc</Kbd>
          {t("common.palette.hintClose")}
        </CommandShortcut>
      </div>
    </CommandDialog>
  );
}
