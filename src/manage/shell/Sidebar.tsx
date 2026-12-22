import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuPanelLeftClose, LuPanelLeftOpen } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { modKeyLabel } from "@/manage/lib/platform";
import { Hint } from "@/manage/ui/tooltip";
import { Badge } from "@/manage/ui/badge";
import { NAV } from "./nav";
import { useShell } from "./ShellContext";
import { usePreferences } from "./preferences";
import { useSession } from "./session";

/** Logo + product name. `compact` shows the mark only. */
export function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation("cms");
  return (
    <Link
      to="/manage"
      className="flex min-w-0 items-center gap-2.5 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={compact ? t("common.brand.name") : undefined}
    >
      <img src="/DMA.png" alt="" width={28} height={28} className="logo-themable size-7 shrink-0 object-contain" />
      {!compact && (
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate font-display text-[0.9375rem] font-semibold tracking-[calc(-0.01em*var(--tracking-scale))]">
            {t("common.brand.name")}
          </span>
          <span className="cms-label mt-1 truncate !text-[0.625rem] !leading-none">{t("common.brand.tagline")}</span>
        </span>
      )}
    </Link>
  );
}

/**
 * The navigation list. Shared by the desktop sidebar (expanded or rail) and
 * the mobile sheet. `onNavigate` lets the sheet close itself.
 */
export function SidebarNav({ rail = false, onNavigate }: { rail?: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation("cms");
  const { dir } = usePreferences();
  const tipSide = dir === "rtl" ? "left" : "right";

  return (
    <nav aria-label={t("common.nav.label")} className="flex flex-col gap-4">
      {NAV.map((group, gi) => (
        <div key={gi} className="flex flex-col gap-0.5">
          {group.labelKey &&
            (rail ? (
              <div aria-hidden className="mx-auto mb-1.5 mt-0.5 h-px w-5 bg-border" />
            ) : (
              <div className="cms-label px-2.5 pb-1.5">{t(group.labelKey)}</div>
            ))}
          {group.items.map(({ to, labelKey, icon: Icon, end }) => {
            const label = t(labelKey);
            const link = (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={onNavigate}
                aria-label={rail ? label : undefined}
                className={cn(
                  "cms-nav-item flex h-8 items-center gap-2.5 rounded-control text-13 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  rail ? "mx-auto w-9 justify-center" : "px-2.5",
                )}
              >
                <Icon className="cms-nav-icon size-4 shrink-0" aria-hidden />
                {!rail && <span className="truncate">{label}</span>}
              </NavLink>
            );
            return rail ? (
              <Hint key={to} label={label} side={tipSide}>
                {link}
              </Hint>
            ) : (
              link
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Desktop sidebar (md and up). Collapses to a 56px icon rail. */
export function Sidebar() {
  const { t } = useTranslation("cms");
  const { collapsed, toggleCollapsed } = useShell();
  const { dir } = usePreferences();
  const session = useSession();
  const ToggleIcon = collapsed ? LuPanelLeftOpen : LuPanelLeftClose;
  const toggleLabel = collapsed ? t("common.shell.expandSidebar") : t("common.shell.collapseSidebar");

  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-border bg-background transition-[width] duration-200 ease-out md:flex",
        collapsed ? "w-[var(--cms-rail-w)]" : "w-[var(--cms-sidebar-w)]",
      )}
    >
      <div className={cn("flex h-14 shrink-0 items-center", collapsed ? "justify-center" : "px-4")}>
        <Brand compact={collapsed} />
      </div>

      <div className={cn("flex-1 overflow-y-auto overflow-x-hidden py-3", collapsed ? "px-0" : "px-2.5")}>
        <SidebarNav rail={collapsed} />
      </div>

      <div className={cn("flex shrink-0 items-center gap-2 border-t border-border p-2.5", collapsed && "flex-col")}>
        {session.isPreview && !collapsed && (
          <Hint label={t("common.shell.previewHint")} side="top">
            <Badge variant="mono" className="ms-1 cursor-default">
              {t("common.shell.preview")}
            </Badge>
          </Hint>
        )}
        <Hint label={toggleLabel} shortcut={`${modKeyLabel}B`} side={dir === "rtl" ? "left" : "right"}>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            className={cn(
              "grid size-8 place-items-center rounded-control text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              !collapsed && "ms-auto",
            )}
          >
            <ToggleIcon className="size-4 rtl:-scale-x-100" aria-hidden />
          </button>
        </Hint>
      </div>
    </aside>
  );
}
