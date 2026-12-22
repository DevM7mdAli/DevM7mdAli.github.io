import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { get, useFormContext, type FieldValues, type FieldPath } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { LuCircleAlert } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { Label } from "@/manage/ui/label";

/** Props Field hands to its control so label, hint and error are wired up. */
export type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
};

export type FieldProps = {
  label: ReactNode;
  /** Hint under the control. */
  description?: ReactNode;
  /** Error text. Omit when `name` is set: it is read from the form. */
  error?: string;
  /** react-hook-form field name: reads its error from <Form> context. */
  name?: string;
  required?: boolean;
  /** "Optional" tag after the label (for forms where most fields are required). */
  optional?: boolean;
  /** Content at the end of the label row (a counter, a "Generate" link…). */
  labelAside?: ReactNode;
  /** Fix the control id (otherwise generated, or taken from the child). */
  id?: string;
  className?: string;
  /**
   * Either one control element (it receives id + aria-* props), or a render
   * function for composite controls whose focusable part is nested, e.g.
   * `{(control) => <Select …><SelectTrigger {...control} /></Select>}`.
   */
  children: ReactElement | ((control: FieldControlProps) => ReactNode);
};

/**
 * Translate an error message. Zod messages in the CMS are i18n keys in the
 * `cms` namespace (e.g. "common.validation.required"); anything else is
 * shown verbatim. Options can be passed as "key|{\"max\":80}".
 */
export function useErrorText() {
  const { t } = useTranslation("cms");
  return (message: string | undefined) => {
    if (!message) return undefined;
    const [key, json] = message.split("|");
    let opts: Record<string, unknown> | undefined;
    try {
      opts = json ? JSON.parse(json) : undefined;
    } catch {
      opts = undefined;
    }
    return t(key, { defaultValue: message, ...opts });
  };
}

/** The error message for `name` from the surrounding <Form>, if any. */
export function useFieldError<T extends FieldValues = FieldValues>(name?: FieldPath<T> | string): string | undefined {
  const ctx = useFormContext();
  if (!name || !ctx) return undefined;
  return (get(ctx.formState.errors, name) as { message?: string } | undefined)?.message;
}

export function FieldError({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="flex items-start gap-1.5 text-xs leading-5 text-destructive">
      <LuCircleAlert className="mt-[3px] size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

export function FieldDescription({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="text-xs leading-5 text-muted-foreground">
      {children}
    </p>
  );
}

/** Label row shared by Field and BilingualField. */
export function FieldLabel({
  htmlFor,
  required,
  optional,
  aside,
  children,
  as,
  id,
}: {
  htmlFor?: string;
  required?: boolean;
  optional?: boolean;
  aside?: ReactNode;
  children: ReactNode;
  /** `legend` inside a fieldset. */
  as?: "label" | "legend";
  id?: string;
}) {
  const { t } = useTranslation("cms");
  const marks = (
    <>
      {required && (
        <>
          <span aria-hidden className="ms-0.5 text-muted-foreground">
            *
          </span>
          {as === "legend" && <span className="sr-only"> ({t("common.form.required")})</span>}
        </>
      )}
      {optional && <span className="ms-1.5 text-xs font-normal text-muted-foreground">{t("common.form.optional")}</span>}
    </>
  );
  return (
    <div className="flex min-h-5 items-center justify-between gap-3">
      {as === "legend" ? (
        <legend id={id} className="float-start text-13 font-medium leading-5 text-foreground">
          {children}
          {marks}
        </legend>
      ) : (
        <Label htmlFor={htmlFor} id={id}>
          {children}
          {marks}
        </Label>
      )}
      {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
    </div>
  );
}

/**
 * Label + control + hint + inline error, wired for assistive tech:
 * `<label for>` → control id, aria-describedby → hint and error,
 * aria-invalid when the error shows, aria-required when required.
 *
 *   <Field name="github_url" label="GitHub" description="Public repo URL">
 *     <Input {...form.register("github_url")} />
 *   </Field>
 */
export function Field({
  label,
  description,
  error: errorProp,
  name,
  required,
  optional,
  labelAside,
  id: idProp,
  className,
  children,
}: FieldProps) {
  const autoId = useId();
  const childId = isValidElement(children) ? (children.props as { id?: string }).id : undefined;
  const id = idProp ?? childId ?? `f${autoId.replace(/:/g, "")}`;
  const formError = useFieldError(name);
  const errorText = useErrorText()(errorProp ?? formError);
  const descId = description ? `${id}-desc` : undefined;
  const errId = errorText ? `${id}-err` : undefined;

  const control: FieldControlProps = {
    id,
    "aria-describedby": [descId, errId].filter(Boolean).join(" ") || undefined,
    "aria-invalid": errorText ? true : undefined,
    "aria-required": required ? true : undefined,
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)} data-invalid={errorText ? "" : undefined}>
      <FieldLabel htmlFor={id} required={required} optional={optional} aside={labelAside}>
        {label}
      </FieldLabel>
      {typeof children === "function" ? children(control) : cloneElement(children, control)}
      <FieldDescription id={descId}>{description}</FieldDescription>
      <FieldError id={errId}>{errorText}</FieldError>
    </div>
  );
}
