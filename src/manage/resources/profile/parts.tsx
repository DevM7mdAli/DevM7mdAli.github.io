import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { useTranslation } from "react-i18next";
import { LuArrowUpRight, LuInfo } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { Button } from "@/manage/ui/button";
import { Hint } from "@/manage/ui/tooltip";

export const isOpenableUrl = (v: string | null | undefined) => Boolean(v && /^(https?:\/\/\S+\.\S+|mailto:\S+@\S+)/i.test(v.trim()));

/**
 * Square "open in a new tab" button that sits after a URL input. Disabled
 * (not hidden) while the value isn't a usable URL, so the row never jumps.
 */
export function OpenLinkButton({ href, label }: { href: string | null | undefined; label?: string }) {
  const { t } = useTranslation("cms");
  const text = label ?? t("profile.fields.open");
  if (!isOpenableUrl(href)) {
    return (
      <Button type="button" variant="outline" size="icon" disabled aria-label={text}>
        <LuArrowUpRight className="rtl:-scale-x-100" aria-hidden />
      </Button>
    );
  }
  const isMail = href!.trim().toLowerCase().startsWith("mailto:");
  return (
    <Hint label={isMail ? text : t("profile.fields.openHint")}>
      <Button variant="outline" size="icon" asChild>
        <a href={href!.trim()} target={isMail ? undefined : "_blank"} rel="noopener noreferrer">
          <LuArrowUpRight className="rtl:-scale-x-100" aria-hidden />
          <span className="sr-only">
            {text}
            {!isMail && ` ${t("common.shell.opensInNewTab")}`}
          </span>
        </a>
      </Button>
    </Hint>
  );
}

/** A quiet inline note under a field: advice, never an error. */
export function Notice({ children, icon: Icon = LuInfo, action, className }: { children: ReactNode; icon?: IconType; action?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-control border border-border bg-surface-2/40 px-3 py-2.5 text-xs leading-5 text-foreground",
        className,
      )}
    >
      <Icon className="mt-[3px] size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <span>{children}</span>
        {action}
      </div>
    </div>
  );
}

/** One titled group on a settings page: mono label + hairline, hint, card. */
export function Section({
  id,
  title,
  hint,
  aside,
  children,
  className,
}: {
  id: string;
  title: ReactNode;
  hint?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("flex scroll-mt-20 flex-col gap-3", className)}>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <h2 id={`${id}-title`} className="cms-label">
            {title}
          </h2>
          <span aria-hidden className="h-px flex-1 bg-border" />
          {aside}
        </div>
        {hint && <p className="text-13 text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex flex-col gap-6 rounded-panel border border-border bg-card p-4 shadow-panel sm:p-5">{children}</div>
    </section>
  );
}
