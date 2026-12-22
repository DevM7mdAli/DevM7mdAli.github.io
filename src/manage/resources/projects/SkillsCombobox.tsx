import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuCheck, LuChevronsUpDown, LuX } from "react-icons/lu";
import type { Skill, SkillGroup } from "@/lib/supabase";
import SkillIcon from "@/components/Skills/SkillIcon";
import type { FieldControlProps } from "@/manage/form";
import { cn } from "@/manage/lib/cn";
import { controlClass } from "@/manage/ui/input";
import { Button } from "@/manage/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/manage/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/manage/ui/popover";

type Props = {
  control: FieldControlProps;
  value: string[];
  onChange: (ids: string[]) => void;
  skills: Skill[];
  groups: SkillGroup[];
  isLoading?: boolean;
  /** Canonical sort for the stored id list. */
  normalize: (ids: string[]) => string[];
};

/**
 * Multi-select for the technologies used on a project: a searchable list
 * (Popover + cmdk) grouped by the Skills section's layers, and the picked
 * skills as removable chips. The popover stays open while toggling, so
 * several skills can be added in one go.
 */
export function SkillsCombobox({ control, value, onChange, skills, groups, isLoading, normalize }: Props) {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = useMemo(() => new Set(value), [value]);
  const byId = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const picked = value.map((id) => byId.get(id)).filter((s): s is Skill => Boolean(s));

  const grouped = useMemo(() => {
    const sortedGroups = [...groups].sort((a, b) => a.sort_order - b.sort_order);
    const out = sortedGroups
      .map((g) => ({ id: String(g.id), name: (lang === "ar" ? g.name_ar || g.name_en : g.name_en || g.name_ar) || g.name, skills: skills.filter((s) => s.group_id === g.id) }))
      .filter((g) => g.skills.length > 0);
    const known = new Set(groups.map((g) => g.id));
    const rest = skills.filter((s) => s.group_id == null || !known.has(s.group_id));
    if (rest.length) out.push({ id: "other", name: t("projects.editor.skillsPicker.ungrouped"), skills: rest });
    return out;
  }, [groups, skills, lang, t]);

  const toggle = (id: string) => onChange(normalize(selected.has(id) ? value.filter((v) => v !== id) : [...value, id]));

  return (
    <div className="flex flex-col gap-2.5">
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            {...control}
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            disabled={isLoading}
            className={cn(controlClass, "flex h-9 items-center justify-between gap-2 text-start")}
          >
            <span className={cn("truncate", picked.length === 0 && "text-muted-foreground")}>
              {picked.length === 0
                ? t("projects.editor.skillsPicker.add")
                : `${t("projects.editor.skillsPicker.edit")} · ${t("projects.editor.skillsPicker.selected", { count: picked.length })}`}
            </span>
            <LuChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-0">
          <Command
            label={t("projects.editor.skillsPicker.listLabel")}
            // Match on the name only (the item value also carries the id, a UUID).
            filter={(_value, query, keywords) =>
              (keywords ?? []).join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()) ? 1 : 0
            }
          >
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder={t("projects.editor.skillsPicker.search")}
              className="h-10 text-13"
            />
            <CommandList aria-multiselectable="true" className="max-h-72">
              <CommandEmpty>
                {skills.length === 0 ? t("projects.editor.skillsPicker.none") : t("projects.editor.skillsPicker.empty", { query: search })}
              </CommandEmpty>
              {grouped.map((g) => (
                <CommandGroup key={g.id} heading={g.name}>
                  {g.skills.map((s) => {
                    const on = selected.has(s.id);
                    return (
                      <CommandItem
                        key={s.id}
                        value={`${s.name} ${s.id}`}
                        keywords={[s.name]}
                        onSelect={() => toggle(s.id)}
                        aria-checked={on}
                        className="h-9 gap-2.5"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-4 shrink-0 place-items-center rounded-[4px] border border-border-strong",
                            on && "border-primary bg-primary text-primary-foreground",
                          )}
                        >
                          {on && <LuCheck className="!size-3 !text-current" strokeWidth={3} />}
                        </span>
                        <span className="grid size-5 shrink-0 place-items-center" aria-hidden>
                          <SkillIcon skill={s} size={16} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                        {!s.is_visible && (
                          <span className="font-mono text-2xs uppercase text-muted-foreground">{t("projects.editor.skillsPicker.hidden")}</span>
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {picked.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("projects.editor.skillsPicker.listLabel")}>
          {picked.map((s) => (
            <li key={s.id} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface-2/50 pe-0.5 ps-2 text-xs text-foreground">
              <span className="grid size-4 place-items-center" aria-hidden>
                <SkillIcon skill={s} size={14} />
              </span>
              <span>{s.name}</span>
              <button
                type="button"
                onClick={() => toggle(s.id)}
                aria-label={t("projects.editor.skillsPicker.remove", { name: s.name })}
                className="grid size-6 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LuX className="size-3" aria-hidden />
              </button>
            </li>
          ))}
          {picked.length > 2 && (
            <li>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onChange([])}>
                {t("projects.editor.skillsPicker.clear")}
              </Button>
            </li>
          )}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{t("projects.editor.skillsPicker.nothingSelected")}</p>
      )}
    </div>
  );
}
