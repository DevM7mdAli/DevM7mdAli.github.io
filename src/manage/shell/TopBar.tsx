import { useTranslation } from "react-i18next";
import {
  LuArrowUpRight,
  LuCommand,
  LuLogOut,
  LuMenu,
  LuMoon,
  LuSearch,
  LuSun,
} from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { modKeyLabel } from "@/manage/lib/platform";
import { Button } from "@/manage/ui/button";
import { Kbd, KbdGroup } from "@/manage/ui/kbd";
import { Hint } from "@/manage/ui/tooltip";
import { Badge } from "@/manage/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/manage/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/manage/ui/dropdown-menu";
import { Breadcrumbs } from "./Breadcrumbs";
import { Brand, SidebarNav } from "./Sidebar";
import { useShell } from "./ShellContext";
import { usePreferences } from "./preferences";
import { useSession } from "./session";

function MobileNav() {
  const { t } = useTranslation("cms");
  const { mobileNavOpen, setMobileNavOpen } = useShell();
  return (
    <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="-ms-1 md:hidden"
        aria-label={t("common.shell.openMenu")}
        onClick={() => setMobileNavOpen(true)}
      >
        <LuMenu />
      </Button>
      <SheetContent side="start" className="w-72 p-0">
        <SheetTitle className="sr-only">{t("common.nav.label")}</SheetTitle>
        <SheetDescription className="sr-only">{t("common.brand.tagline")}</SheetDescription>
        <div className="flex h-14 items-center px-4">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto px-2.5 py-3">
          <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function AccountMenu() {
  const { t } = useTranslation("cms");
  const session = useSession();
  const { setPaletteOpen } = useShell();
  const initial = (session.email.trim()[0] ?? "?").toUpperCase();

  return (
    <DropdownMenu>
      <Hint label={t("common.shell.account")}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t("common.shell.account")}
            className="ms-1 grid size-8 place-items-center rounded-full border border-border bg-surface-2 font-mono text-xs font-semibold text-foreground outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {initial}
          </button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="text-xs text-muted-foreground">{t("common.shell.signedInAs")}</span>
          <span className="truncate font-medium" dir="ltr">
            {session.email}
          </span>
          {session.isPreview && (
            <Badge variant="mono" className="mt-1.5 self-start">
              {t("common.shell.preview")}
            </Badge>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setPaletteOpen(true)}>
          <LuCommand />
          {t("common.palette.title")}
          <DropdownMenuShortcut>{modKeyLabel}K</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/" target="_blank" rel="noopener noreferrer">
            <LuArrowUpRight className="rtl:-scale-x-100" />
            {t("common.actions.viewSite")}
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void session.signOut()}>
          <LuLogOut className="rtl:-scale-x-100" />
          {t("common.actions.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopBar() {
  const { t } = useTranslation("cms");
  const { setPaletteOpen } = useShell();
  const { theme, toggleTheme, toggleLang } = usePreferences();
  const themeLabel = theme === "dark" ? t("common.shell.themeToLight") : t("common.shell.themeToDark");

  return (
    <header className="sticky top-0 z-sticky flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:px-5">
      <MobileNav />
      <Breadcrumbs className="flex-1" />

      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        aria-keyshortcuts="Meta+K Control+K"
        className={cn(
          "group hidden h-8 w-60 items-center gap-2 rounded-control border border-input bg-surface px-2.5 text-13 text-muted-foreground outline-none transition-colors lg:flex",
          "hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        <LuSearch className="size-3.5" aria-hidden />
        <span className="flex-1 truncate text-start">{t("common.shell.search")}</span>
        <KbdGroup aria-hidden>
          <Kbd>{modKeyLabel}</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </button>
      <Hint label={t("common.shell.search")} shortcut={`${modKeyLabel}K`}>
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          aria-label={t("common.shell.search")}
          onClick={() => setPaletteOpen(true)}
        >
          <LuSearch />
        </Button>
      </Hint>

      <div className="flex items-center gap-0.5">
        <Hint label={t("common.actions.viewSite")}>
          <Button variant="ghost" size="icon-sm" asChild className="hidden sm:inline-flex">
            <a href="/" target="_blank" rel="noopener noreferrer">
              <LuArrowUpRight className="rtl:-scale-x-100" aria-hidden />
              <span className="sr-only">
                {t("common.actions.viewSite")} {t("common.shell.opensInNewTab")}
              </span>
            </a>
          </Button>
        </Hint>
        <Hint label={themeLabel}>
          <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label={themeLabel}>
            {theme === "dark" ? <LuSun /> : <LuMoon />}
          </Button>
        </Hint>
        <Hint label={t("common.shell.languageSwitch")}>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleLang}
            aria-label={t("common.shell.languageSwitch")}
            className="font-mono text-xs font-semibold"
          >
            <span lang={t("common.shell.languageCode") === "EN" ? "en" : "ar"}>{t("common.shell.languageCode")}</span>
          </Button>
        </Hint>
        <AccountMenu />
      </div>
    </header>
  );
}
