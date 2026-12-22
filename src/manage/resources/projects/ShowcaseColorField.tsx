import { useTranslation } from "react-i18next";
import { LuPipette } from "react-icons/lu";
import { SHOWCASE_PRESET_COLORS } from "@/components/projects/FeaturedProjectStack";
import type { FieldControlProps } from "@/manage/form";
import { cn } from "@/manage/lib/cn";
import { Input } from "@/manage/ui/input";

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Accent for the walk's floating screen: Auto (palette by position), one of
 * the site's presets, or any hex. The swatches are content colours (what the
 * site will render), not CMS chrome.
 */
export function ShowcaseColorField({
  control,
  value,
  onChange,
  autoColor,
}: {
  control: FieldControlProps;
  value: string;
  onChange: (hex: string) => void;
  /** What "Auto" resolves to for this project's position. */
  autoColor: string;
}) {
  const { t } = useTranslation("cms");
  const current = value.trim().toLowerCase();
  const isPreset = SHOWCASE_PRESET_COLORS.some((h) => h.toLowerCase() === current);
  const swatch = "relative grid size-7 shrink-0 place-items-center rounded-full outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
  const ring = "ring-2 ring-foreground ring-offset-2 ring-offset-card";

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t("projects.editor.fields.showcaseColor")} className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          aria-pressed={current === ""}
          onClick={() => onChange("")}
          className={cn(
            "inline-flex h-7 items-center gap-2 rounded-full border border-border bg-surface pe-3 ps-1 text-xs font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
            current === "" && "border-foreground",
          )}
        >
          <span aria-hidden className="size-5 rounded-full" style={{ background: autoColor, opacity: 0.85 }} />
          {t("projects.editor.fields.colorAuto")}
        </button>
        <span aria-hidden className="h-5 w-px bg-border" />
        {SHOWCASE_PRESET_COLORS.map((hex) => {
          const on = current === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-pressed={on}
              aria-label={t("projects.editor.fields.colorPreset", { hex })}
              title={hex}
              onClick={() => onChange(hex)}
              className={cn(swatch, on && ring)}
              style={{ background: hex }}
            />
          );
        })}
        <label
          className={cn(swatch, "cursor-pointer border border-dashed border-border-strong bg-surface text-muted-foreground hover:text-foreground", current && !isPreset && ring)}
          style={current && !isPreset && HEX.test(value) ? { background: value, borderStyle: "solid" } : undefined}
          title={t("projects.editor.fields.colorCustom")}
        >
          {!(current && !isPreset && HEX.test(value)) && <LuPipette className="size-3.5" aria-hidden />}
          <input
            type="color"
            value={HEX.test(value) ? value : autoColor}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={t("projects.editor.fields.colorCustom")}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <Input
          {...control}
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={autoColor}
          spellCheck={false}
          autoComplete="off"
          className="h-8 w-32 font-mono text-xs uppercase"
        />
      </div>
    </div>
  );
}
