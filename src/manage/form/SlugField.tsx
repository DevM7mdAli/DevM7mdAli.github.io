import { useEffect, useId, useState, type ReactNode } from "react";
import { get, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { LuLink, LuRefreshCw } from "react-icons/lu";
import { slugify } from "@/lib/supabase";
import { cn } from "@/manage/lib/cn";
import { controlClass } from "@/manage/ui/input";
import { FieldDescription, FieldError, FieldLabel, useErrorText, useFieldError } from "./Field";

export type SlugFieldProps = {
  /** Form field holding the slug, e.g. "slug". */
  name: string;
  /** Form field it is derived from, e.g. "title_en". Several fields are
   *  joined with a space before slugifying, e.g. ["company_name", "role_en"]. */
  source: string | string[];
  label: ReactNode;
  /** Shown before the input, e.g. "/projects/". Always LTR. */
  prefix?: string;
  description?: ReactNode;
  required?: boolean;
  /** Replace "Synced with title" / "Sync with title" when the source isn't a title. */
  autoLabel?: ReactNode;
  resyncLabel?: ReactNode;
  className?: string;
};

/** Same rule the database uses (public.slugify, migration 0004). */
export const toSlug = slugify;

/**
 * Follows `source` (slugified) until the user types in it. Records that
 * already have a slug start detached, because changing a published URL
 * should be deliberate; "Sync with title" re-attaches it.
 *
 * Pair with a schema rule such as
 *   slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "common.validation.slug")
 */
export function SlugField({ name, source, label, prefix, description, required, autoLabel, resyncLabel, className }: SlugFieldProps) {
  const { t } = useTranslation("cms");
  const { register, setValue, control, formState } = useFormContext();
  const watched = useWatch({ control, name: source as string }) as unknown;
  const sourceValue = Array.isArray(watched)
    ? watched.filter((v) => typeof v === "string" && v.trim()).join(" ")
    : (watched as string | undefined);
  const defaultSlug = get(formState.defaultValues, name) as string | undefined;
  // "default": linked only for new records; then the user's choice wins.
  const [mode, setMode] = useState<"default" | "auto" | "manual">("default");
  const linked = mode === "auto" || (mode === "default" && !defaultSlug);

  useEffect(() => {
    if (!linked) return;
    setValue(name, slugify(sourceValue ?? ""), {
      shouldDirty: true,
      shouldValidate: formState.isSubmitted,
    });
  }, [linked, sourceValue, name, setValue, formState.isSubmitted]);

  const id = `slug${useId().replace(/:/g, "")}`;
  const errorText = useErrorText()(useFieldError(name));
  const descId = `${id}-desc`;
  const hintId = `${id}-hint`;
  const errId = errorText ? `${id}-err` : undefined;
  const field = register(name, {
    onChange: () => setMode("manual"),
  });

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <div
        dir="ltr"
        className={cn(
          controlClass,
          "flex h-9 items-center gap-0 px-0 focus-within:border-ring/50 focus-within:ring-[3px] focus-within:ring-ring/10",
          errorText && "border-destructive/70",
        )}
      >
        {prefix && (
          <span className="select-none whitespace-nowrap ps-3 font-mono text-xs text-muted-foreground" aria-hidden>
            {prefix}
          </span>
        )}
        <input
          id={id}
          {...field}
          dir="ltr"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-describedby={[descId, hintId, errId].filter(Boolean).join(" ")}
          aria-invalid={errorText ? true : undefined}
          aria-required={required || undefined}
          className={cn("h-full min-w-0 flex-1 bg-transparent font-mono text-13 outline-none", prefix ? "pe-3" : "px-3")}
        />
      </div>
      <div id={descId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <LuLink className="size-3" aria-hidden />
          {linked ? (autoLabel ?? t("common.form.slug.auto")) : t("common.form.slug.manual")}
        </span>
        {!linked && (
          <button
            type="button"
            onClick={() => setMode("auto")}
            className="inline-flex items-center gap-1 rounded-chip text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LuRefreshCw className="size-3" aria-hidden />
            {resyncLabel ?? t("common.form.slug.resync")}
          </button>
        )}
      </div>
      <FieldDescription id={hintId}>{description ?? t("common.form.slug.hint")}</FieldDescription>
      <FieldError id={errId}>{errorText}</FieldError>
    </div>
  );
}
