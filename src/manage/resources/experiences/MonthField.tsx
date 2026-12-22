import { useId, useMemo, type ReactNode } from "react";
import { useController, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { cn } from "@/manage/lib/cn";
import { FieldDescription, FieldError, FieldLabel, useErrorText, useFieldError } from "@/manage/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/manage/ui/select";

const FIRST_YEAR = 1990;

type MonthFieldProps = {
  /** Form field holding `YYYY-MM` (or a partial `YYYY-` / `-MM`). */
  name: string;
  label: ReactNode;
  description?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  /** Called after the value changes (e.g. to re-validate a dependent field). */
  onValueChange?: (value: string) => void;
  className?: string;
};

/**
 * Month + year picker built from two selects. `<input type="month">` is
 * still a plain text box in Firefox and desktop Safari, so it can't be
 * relied on for a required date. Month names follow the CMS language, on
 * the Gregorian calendar the site prints.
 */
export function MonthField({ name, label, description, required, disabled, onValueChange, className }: MonthFieldProps) {
  const { t, i18n } = useTranslation("cms");
  const { control } = useFormContext();
  const { field } = useController({ control, name });
  const base = `mf${useId().replace(/:/g, "")}`;
  const errorText = useErrorText()(useFieldError(name));
  const value = typeof field.value === "string" ? field.value : "";
  const [year = "", month = ""] = value.split("-");

  const months = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(i18n.language === "ar" ? "ar" : "en-US", { month: "long", calendar: "gregory" });
    return Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1).padStart(2, "0"), label: fmt.format(new Date(2000, i, 1)) }));
  }, [i18n.language]);

  const years = useMemo(() => {
    const last = new Date().getFullYear() + 1;
    const list = Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => String(last - i));
    // Keep an out-of-range stored year selectable rather than blank.
    if (year && !list.includes(year)) list.push(year);
    return list;
  }, [year]);

  const set = (y: string, m: string) => {
    const next = y || m ? `${y}-${m}` : "";
    field.onChange(next);
    onValueChange?.(next);
  };

  const legendId = `${base}-legend`;
  const descId = description ? `${base}-desc` : undefined;
  const errId = errorText ? `${base}-err` : undefined;
  const describedBy = [descId, errId].filter(Boolean).join(" ") || undefined;
  const invalid = errorText ? true : undefined;

  return (
    <fieldset className={cn("flex min-w-0 flex-col gap-1.5", className)} disabled={disabled} data-invalid={invalid ? "" : undefined}>
      <FieldLabel as="legend" id={legendId} required={required}>
        {label}
      </FieldLabel>
      <span id={`${base}-month-label`} className="sr-only">
        {t("experiences.editor.fields.month")}
      </span>
      <span id={`${base}-year-label`} className="sr-only">
        {t("experiences.editor.fields.year")}
      </span>
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
        <Select value={month} onValueChange={(m) => set(year, m)} disabled={disabled}>
          <SelectTrigger
            ref={field.ref}
            id={`${base}-month`}
            aria-labelledby={`${legendId} ${base}-month-label`}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={required || undefined}
            onBlur={field.onBlur}
          >
            <SelectValue placeholder={t("experiences.editor.fields.monthPlaceholder")} />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {months.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={year} onValueChange={(y) => set(y, month)} disabled={disabled}>
          <SelectTrigger
            id={`${base}-year`}
            aria-labelledby={`${legendId} ${base}-year-label`}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={required || undefined}
            className="font-mono tabular-nums"
          >
            <SelectValue placeholder={t("experiences.editor.fields.yearPlaceholder")} />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {years.map((y) => (
              <SelectItem key={y} value={y} className="font-mono tabular-nums">
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <FieldDescription id={descId}>{description}</FieldDescription>
      <FieldError id={errId}>{errorText}</FieldError>
    </fieldset>
  );
}
