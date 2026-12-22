import { Fragment } from "react";
import { Link, useMatches } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/manage/lib/cn";
import { useShell } from "./ShellContext";

/** Route `handle` used by the CMS. `crumb` is a key in the `cms` namespace. */
export type CmsRouteHandle = { crumb?: string };

/**
 * Built from the matched routes' `handle.crumb` (see App.tsx), so it follows
 * the URL with no per-page wiring. The last crumb can be replaced with a
 * record's name via usePageCrumb().
 */
export function Breadcrumbs({ className }: { className?: string }) {
  const { t } = useTranslation("cms");
  const { crumbLabel } = useShell();
  const matches = useMatches();

  const crumbs = matches
    .filter((m) => (m.handle as CmsRouteHandle | undefined)?.crumb)
    .map((m) => ({ to: m.pathname, label: t((m.handle as CmsRouteHandle).crumb!) }))
    // A crumb-carrying index route shares its parent's path: keep the deepest.
    .filter((c, i, all) => all[i + 1]?.to.replace(/\/$/, "") !== c.to.replace(/\/$/, ""));
  if (crumbs.length === 0) return null;
  if (crumbLabel) crumbs[crumbs.length - 1] = { ...crumbs[crumbs.length - 1], label: crumbLabel };
  const deduped = crumbs;

  return (
    <nav aria-label={t("common.crumbs.label")} className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-1.5 text-13">
        {deduped.map((c, i) => {
          const last = i === deduped.length - 1;
          return (
            <Fragment key={c.to + i}>
              {i > 0 && (
                <li aria-hidden className="select-none text-muted-foreground/50 hidden sm:block">
                  /
                </li>
              )}
              <li className={cn("min-w-0", !last && "hidden sm:block")}>
                {last ? (
                  <span aria-current="page" className="block truncate font-medium text-foreground">
                    {c.label}
                  </span>
                ) : (
                  <Link
                    to={c.to}
                    className="block truncate rounded-chip text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {c.label}
                  </Link>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
