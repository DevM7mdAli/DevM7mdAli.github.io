import { useId, type ReactNode } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { cn } from "@/manage/lib/cn";
import { Input } from "@/manage/ui/input";
import { Textarea } from "@/manage/ui/textarea";
import { StatusDot } from "@/manage/components/StatusDot";
import { FieldControlProps, FieldDescription, FieldError, FieldLabel, useErrorText, useFieldError } from "./Field";

export type Lang = "en" | "ar";

export type BilingualControlProps = FieldControlProps & {
  dir: "ltr" | "rtl";
  lang: Lang;
  "aria-labelledby": string;
};

export type BilingualFieldProps = {
  label: ReactNode;
  description?: ReactNode;
  /** Field names in the form, e.g. { en: "title_en", ar: "title_ar" }. */
  names: { en: string; ar: string };
  /** Both required (true) or per language. Drives the marker + aria-required. */
  required?: boolean | { en?: boolean; ar?: boolean };
  /** Textarea instead of a single-line input. */
  multiline?: boolean;
  rows?: number;
  placeholder?: { en?: string; ar?: string };
  /** Shows a live "12 / 80" counter per language (validation is the schema's job). */
  maxLength?: number;
  /**
   * Escape hatch for custom editors. Spread `control` onto the focusable
   * element; it carries id, aria-*, dir and lang.
   */
  render?: (args: { lang: Lang; name: string; control: BilingualControlProps }) => ReactNode;
  className?: string;
};

const LANGS: Lang[] = ["en", "ar"];

/**
 * English and Arabic versions of one field, side by side on wide screens and
 * stacked on narrow ones. The Arabic control is dir="rtl" lang="ar" and the
 * English one dir="ltr" lang="en" regardless of the UI language. Each
 * language shows a completeness dot (filled = has content). Must be used
 * inside <Form> (react-hook-form's FormProvider).
 *
 *   <BilingualField label="Title" names={{ en: "title_en", ar: "title_ar" }} required />
 *   <BilingualField label="Description" names={{ en: "description_en", ar: "description_ar" }} multiline rows={5} />
 */
export function BilingualField({
  label,
  description,
  names,
  required,
  multiline,
  rows = 4,
  placeholder,
  maxLength,
  render,
  className,
}: BilingualFieldProps) {
  const { t } = useTranslation("cms");
  const { register, control } = useFormContext();
  const values = useWatch({ control, name: [names.en, names.ar] }) as [unknown, unknown];
  const base = `bf${useId().replace(/:/g, "")}`;
  const descId = description ? `${base}-desc` : undefined;
  const legendId = `${base}-legend`;
  const errorText = useErrorText();
  const errors = { en: errorText(useFieldError(names.en)), ar: errorText(useFieldError(names.ar)) };
  const isRequired = (l: Lang) => (typeof required === "object" ? Boolean(required[l]) : Boolean(required));

  return (
    <fieldset className={cn("flex min-w-0 flex-col gap-2", className)} aria-describedby={descId}>
      <FieldLabel as="legend" id={legendId} required={isRequired("en") || isRequired("ar")}>
        {label}
      </FieldLabel>

      <div className="grid gap-3 lg:grid-cols-2">
        {LANGS.map((l, i) => {
          const name = names[l];
          const id = `${base}-${l}`;
          const errId = errors[l] ? `${id}-err` : undefined;
          const value = typeof values[i] === "string" ? (values[i] as string) : "";
          const filled = value.trim().length > 0;
          const langName = t(`common.form.bilingual.${l}`);
          const state = t(`common.form.bilingual.${filled ? "complete" : "missing"}`);
          const controlProps: BilingualControlProps = {
            id,
            // "Title, English": the group legend plus the language label.
            "aria-labelledby": `${legendId} ${id}-label`,
            dir: l === "ar" ? "rtl" : "ltr",
            lang: l,
            "aria-describedby": [descId, errId].filter(Boolean).join(" ") || undefined,
            "aria-invalid": errors[l] ? true : undefined,
            "aria-required": isRequired(l) ? true : undefined,
          };

          return (
            <div key={l} className="flex min-w-0 flex-col gap-1.5" data-invalid={errors[l] ? "" : undefined}>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={id} id={`${id}-label`} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span aria-hidden className="rounded-chip border border-border px-1 font-mono text-2xs uppercase leading-4 text-foreground">
                    {l}
                  </span>
                  <span>{langName}</span>
                </label>
                <span className="flex items-center gap-2">
                  {maxLength !== undefined && (
                    <span
                      className={cn("font-mono text-2xs tabular-nums text-muted-foreground", value.length > maxLength && "text-destructive")}
                      aria-hidden
                    >
                      {value.length}/{maxLength}
                    </span>
                  )}
                  <StatusDot
                    variant={filled ? "filled" : "ring"}
                    size={7}
                    showLabel={false}
                    label={t("common.form.bilingual.status", { lang: langName, state })}
                  />
                </span>
              </div>

              {render ? (
                render({ lang: l, name, control: controlProps })
              ) : multiline ? (
                <Textarea
                  rows={rows}
                  placeholder={placeholder?.[l]}
                  {...register(name)}
                  {...controlProps}
                  className={cn(l === "ar" && "font-cms text-[0.9375rem] leading-loose")}
                />
              ) : (
                <Input placeholder={placeholder?.[l]} {...register(name)} {...controlProps} />
              )}
              <FieldError id={errId}>{errors[l]}</FieldError>
            </div>
          );
        })}
      </div>
      <FieldDescription id={descId}>{description}</FieldDescription>
    </fieldset>
  );
}
