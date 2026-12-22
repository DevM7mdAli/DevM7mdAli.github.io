import { forwardRef, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { LuCheck, LuChevronDown, LuSearch, LuX } from "react-icons/lu";
import { iconRegistry, iconRegistryKeys } from "@/lib/iconRegistry";
import { cn } from "@/manage/lib/cn";
import { controlClass } from "@/manage/ui/input";
import { Input } from "@/manage/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/manage/ui/popover";
import type { FieldControlProps } from "@/manage/form";

/** "SiTailwindcss" → "tailwindcss": what people actually type. */
const humanize = (key: string) =>
  key
    .replace(/^(Si|Fa|Tb|Ri|Io)(?=[A-Z])/, "")
    .replace(/^Logo(?=[A-Z])/, "")
    .replace(/^Brand(?=[A-Z])/, "")
    .replace(/(?<=[a-z])Fill$/, "");

/** Registry keys in the order people scan them: by visible name. */
const SORTED_KEYS = [...iconRegistryKeys].sort((a, b) => humanize(a).localeCompare(humanize(b)));

const COLUMNS = 5;

type Props = Partial<FieldControlProps> & {
  value: string;
  onChange: (key: string) => void;
  color: string;
};

/**
 * The bundled icon registry as a searchable grid in a popover. Arrow keys
 * move through the grid, Enter picks, Escape closes. A key that isn't in the
 * registry (set by hand under "Advanced") shows as "not bundled".
 */
export const IconPicker = forwardRef<HTMLButtonElement, Props>(function IconPicker({ value, onChange, color, ...control }, ref) {
  const { t } = useTranslation("cms");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const Current = value ? iconRegistry[value] : undefined;

  const keys = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SORTED_KEYS;
    return SORTED_KEYS.filter((k) => k.toLowerCase().includes(q) || humanize(k).toLowerCase().includes(q));
  }, [query]);

  const pick = (key: string) => {
    onChange(key);
    setOpen(false);
  };

  const focusCell = (i: number) => {
    const cells = grid.current?.querySelectorAll<HTMLButtonElement>("[data-cell]");
    if (!cells?.length) return;
    cells[Math.max(0, Math.min(i, cells.length - 1))]?.focus();
  };

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cells = Array.from(grid.current?.querySelectorAll<HTMLButtonElement>("[data-cell]") ?? []);
    const i = cells.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      ArrowDown: COLUMNS,
      ArrowUp: -COLUMNS,
    };
    if (e.key in step) {
      e.preventDefault();
      const next = i + step[e.key];
      if (next < 0 && e.key === "ArrowUp") {
        (e.currentTarget.parentElement?.querySelector("input") as HTMLInputElement | null)?.focus();
        return;
      }
      focusCell(next);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusCell(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusCell(cells.length - 1);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          {...control}
          aria-label={`${t("skills.fields.icon")}: ${value ? (Current ? humanize(value) : value) : t("skills.icon.none")}`}
          aria-haspopup="dialog"
          className={cn(controlClass, "flex h-11 items-center gap-3 px-2.5 text-start")}
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-chip border border-border bg-surface-2/50">
            {Current ? <Current size={16} color={color} aria-hidden /> : <span aria-hidden className="size-3 rounded-full border border-dashed border-border-strong" />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-13 text-foreground">
              {value ? (Current ? humanize(value) : value) : t("skills.icon.none")}
            </span>
            <span className={cn("truncate text-2xs text-muted-foreground", Current ? "font-mono" : "ltr:font-mono")}>
              {value ? Current ? <bdi>{value}</bdi> : t("skills.icon.notBundled") : t("skills.icon.chooseHint")}
            </span>
          </span>
          <LuChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[17rem] p-0" onOpenAutoFocus={(e) => {
          // Search first, with the current icon scrolled into view.
          e.preventDefault();
          search.current?.focus();
          grid.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
        }}
      >
        <div className="flex flex-col">
          <div className="relative border-b border-border p-2">
            <LuSearch className="pointer-events-none absolute start-4 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              ref={search}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  focusCell(0);
                } else if (e.key === "Enter" && keys.length > 0) {
                  e.preventDefault();
                  pick(keys[0]);
                }
              }}
              placeholder={t("skills.icon.search")}
              aria-label={t("skills.icon.search")}
              className="h-8 ps-8 [&::-webkit-search-cancel-button]:hidden"
              dir="ltr"
            />
          </div>
          <div
            ref={grid}
            role="group"
            aria-label={t("skills.icon.library")}
            onKeyDown={onGridKeyDown}
            className="grid max-h-72 grid-cols-5 gap-1 overflow-y-auto p-2"
          >
            {keys.map((key) => {
              const Icon = iconRegistry[key];
              const selected = key === value;
              return (
                <button
                  key={key}
                  type="button"
                  data-cell
                  aria-pressed={selected}
                  aria-label={humanize(key)}
                  title={key}
                  onClick={() => pick(key)}
                  className={cn(
                    "relative flex h-16 flex-col items-center justify-center gap-1.5 rounded-chip px-1 text-foreground outline-none transition-colors",
                    "hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                    selected && "bg-selected",
                  )}
                >
                  <Icon size={20} aria-hidden />
                  <span dir="ltr" className="w-full truncate text-center font-mono text-[10px] leading-3 text-muted-foreground">
                    {humanize(key)}
                  </span>
                  {selected && <LuCheck className="absolute end-1 top-1 size-3" aria-hidden />}
                </button>
              );
            })}
            {keys.length === 0 && (
              <p className="col-span-full px-2 py-6 text-center text-13 text-muted-foreground">
                {t("skills.icon.noMatch", { query: query.trim() })}
              </p>
            )}
          </div>
          {value && (
            <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
              <span className="text-xs text-muted-foreground">{t("skills.icon.registryCount", { count: iconRegistryKeys.length })}</span>
              <button
                type="button"
                onClick={() => pick("")}
                className="inline-flex items-center gap-1 rounded-chip px-1.5 py-0.5 text-xs text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LuX className="size-3" aria-hidden />
                {t("skills.icon.clear")}
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
});
