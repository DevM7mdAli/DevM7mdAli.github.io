import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useDropzone, type Accept, type FileRejection } from "react-dropzone";
import { useController, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { LuImagePlus, LuLoaderCircle, LuReplace, LuTrash2 } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { formatBytes, prepareImage, type PrepareImageOptions, type Uploader } from "@/manage/lib/upload";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Hint } from "@/manage/ui/tooltip";
import { Field, FieldDescription, FieldError, FieldLabel, useErrorText, useFieldError } from "./Field";

const DEFAULT_ACCEPT: Accept = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "image/gif": [".gif"],
};

const ASPECT = {
  video: "aspect-video",
  wide: "aspect-[21/9]",
  square: "aspect-square",
  portrait: "aspect-[4/5]",
} as const;

export type ImageFieldProps = {
  label: ReactNode;
  description?: ReactNode;
  /** Current public URL (null/empty = no image). */
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  /** Storage-agnostic: receives the optimised file, resolves to its public URL. */
  upload: Uploader;
  /** Alt text. Pass `onAltChange` to render the (required) alt input. */
  alt?: string;
  onAltChange?: (alt: string) => void;
  altRequired?: boolean;
  required?: boolean;
  error?: string;
  altError?: string;
  /** Preview frame. Default "video" (16:9). */
  aspect?: keyof typeof ASPECT;
  /** "cover" for photos/screenshots, "contain" for logos. */
  fit?: "cover" | "contain";
  /** WebP encoding options, or false to upload the file untouched. */
  compress?: PrepareImageOptions | false;
  /** Largest file accepted *before* optimising. Default 25 MB. */
  maxInputMB?: number;
  accept?: Accept;
  disabled?: boolean;
  /** Lets the form disable Save while an upload is in flight. */
  onBusyChange?: (busy: boolean) => void;
  className?: string;
  /** Classes for the preview frame only, e.g. "w-40" for a small logo while
   *  the hint and error text keep the field's full width. */
  frameClassName?: string;
};

type Phase = "idle" | "optimising" | "uploading";

/**
 * Drag-and-drop (or click / Enter / Space) image picker that converts to
 * WebP in the browser, uploads through the `upload` prop and reports the
 * public URL. Shows a preview, progress, replace/remove, and a required alt
 * text input. Controlled; see ImageFormField for react-hook-form.
 *
 *   <ImageField label="Cover" value={url} onChange={setUrl}
 *     upload={storageUploader("projects")} alt={alt} onAltChange={setAlt} />
 */
export function ImageField({
  label,
  description,
  value,
  onChange,
  upload,
  alt,
  onAltChange,
  altRequired = true,
  required,
  error,
  altError,
  aspect = "video",
  fit = "cover",
  compress,
  maxInputMB = 25,
  accept = DEFAULT_ACCEPT,
  disabled,
  onBusyChange,
  className,
  frameClassName,
}: ImageFieldProps) {
  const { t } = useTranslation("cms");
  const base = `img${useId().replace(/:/g, "")}`;
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [savedSize, setSavedSize] = useState<number | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  const busy = phase !== "idle";
  const errorText = useErrorText()(error) ?? localError ?? undefined;
  const altErrorText = useErrorText()(altError);
  const shown = localPreview ?? value ?? null;
  const maxLabel = formatBytes(maxInputMB * 1024 * 1024);

  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  // Revoke the object URL we created when it is replaced or on unmount.
  const swapPreview = (url: string | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = url;
    setLocalPreview(url);
  };
  useEffect(() => () => swapPreview(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFile = async (file: File) => {
    setLocalError(null);
    setSavedSize(null);
    swapPreview(URL.createObjectURL(file));
    try {
      let prepared = file;
      if (compress !== false) {
        setPhase("optimising");
        setProgress(0);
        prepared = await prepareImage(file, { ...compress, onProgress: setProgress });
      }
      setPhase("uploading");
      const url = await upload(prepared);
      onChange(url);
      setSavedSize(prepared.size);
    } catch (err) {
      swapPreview(null);
      const message = err instanceof Error ? err.message : String(err);
      setLocalError(t("common.form.image.failed"));
      toast.error(t("common.form.image.failed"), { description: message });
    } finally {
      setPhase("idle");
    }
  };

  const onDrop = (files: File[], rejections: FileRejection[]) => {
    if (rejections.length > 0) {
      const tooBig = rejections[0].errors.some((e) => e.code === "file-too-large");
      setLocalError(tooBig ? t("common.form.image.tooLarge", { size: maxLabel }) : t("common.form.image.rejected"));
      return;
    }
    if (files[0]) void handleFile(files[0]);
  };

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept,
    multiple: false,
    maxFiles: 1,
    maxSize: maxInputMB * 1024 * 1024,
    disabled: disabled || busy,
    // With an image showing, clicks on the preview do nothing; Replace opens
    // the picker explicitly. Drops still work everywhere.
    noClick: Boolean(shown),
    noKeyboard: Boolean(shown),
  });

  const remove = () => {
    swapPreview(null);
    setSavedSize(null);
    onChange(null);
    onAltChange?.("");
  };

  const labelId = `${base}-label`;
  const descId = description ? `${base}-desc` : undefined;
  const errId = errorText ? `${base}-err` : undefined;
  const constraintsId = `${base}-hint`;
  const describedBy = [descId, constraintsId, errId].filter(Boolean).join(" ");

  return (
    <div className={cn("flex flex-col gap-1.5", className)} data-invalid={errorText ? "" : undefined}>
      <FieldLabel id={labelId} required={required}>
        {label}
      </FieldLabel>

      <div
        {...getRootProps({
          role: shown ? "group" : "button",
          "aria-labelledby": labelId,
          "aria-describedby": describedBy,
          "aria-invalid": errorText ? true : undefined,
          "aria-busy": busy || undefined,
          "aria-disabled": disabled || undefined,
        })}
        data-drag-active={isDragActive ? "" : undefined}
        className={cn(
          "cms-dropzone relative overflow-hidden rounded-panel border border-dashed border-input outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          ASPECT[aspect],
          !shown && !busy && "cursor-pointer",
          shown && "border-solid border-border bg-surface-2/40",
          errorText && "border-destructive/60",
          (disabled || busy) && "cursor-default",
          frameClassName,
        )}
      >
        <input {...getInputProps()} aria-hidden />

        {shown ? (
          <img
            src={shown}
            alt={alt || t("common.form.image.preview")}
            className={cn("absolute inset-0 size-full", fit === "cover" ? "object-cover" : "object-contain p-6", busy && "opacity-40")}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <span className="grid size-10 place-items-center rounded-full border border-border bg-surface text-muted-foreground">
              <LuImagePlus className="size-[18px]" aria-hidden />
            </span>
            <span className="text-13 font-medium text-foreground">
              {isDragActive ? t("common.form.image.dropActive") : t("common.form.image.drop")}
            </span>
          </div>
        )}

        {isDragActive && shown && (
          <div className="absolute inset-0 grid place-items-center bg-background/70 text-13 font-medium backdrop-blur-sm">
            {t("common.form.image.dropActive")}
          </div>
        )}

        {busy && (
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-background/90 to-transparent p-3 pt-8" role="status" aria-live="polite">
            <span className="flex items-center gap-2 text-xs font-medium">
              <LuLoaderCircle className="size-3.5 animate-spin" aria-hidden />
              {phase === "optimising" ? `${t("common.form.image.optimising")} ${Math.round(progress)}%` : t("common.form.image.uploading")}
            </span>
            <span className="relative h-1 overflow-hidden rounded-full bg-foreground/10">
              {phase === "optimising" ? (
                <span className="absolute inset-y-0 start-0 bg-foreground transition-[width] duration-150" style={{ width: `${progress}%` }} />
              ) : (
                <span className="cms-progress-indeterminate absolute inset-y-0 start-0 w-2/5 bg-foreground" />
              )}
            </span>
          </div>
        )}

        {shown && !busy && (
          <div className="absolute end-2 top-2 flex gap-1.5">
            <Hint label={t("common.form.image.replace")}>
              <Button type="button" variant="outline" size="icon-sm" className="bg-popover/90 backdrop-blur" onClick={open} disabled={disabled} aria-label={t("common.form.image.replace")}>
                <LuReplace />
              </Button>
            </Hint>
            <Hint label={t("common.form.image.remove")}>
              <Button type="button" variant="outline" size="icon-sm" className="bg-popover/90 text-destructive backdrop-blur hover:text-destructive" onClick={remove} disabled={disabled} aria-label={t("common.form.image.remove")}>
                <LuTrash2 />
              </Button>
            </Hint>
          </div>
        )}
      </div>

      <p id={constraintsId} className="flex flex-wrap gap-x-2 text-xs leading-5 text-muted-foreground">
        <span>{t("common.form.image.constraints", { size: maxLabel })}</span>
        {savedSize !== null && <span className="font-mono">· {t("common.form.image.saved", { size: formatBytes(savedSize) })}</span>}
      </p>
      <FieldDescription id={descId}>{description}</FieldDescription>
      <FieldError id={errId}>{errorText}</FieldError>

      {onAltChange && (shown || alt) && (
        <Field
          className="mt-2"
          label={t("common.form.image.alt")}
          description={t("common.form.image.altHint")}
          error={altErrorText}
          required={altRequired}
        >
          <Input value={alt ?? ""} onChange={(e) => onAltChange(e.target.value)} placeholder={t("common.form.image.altPlaceholder")} disabled={disabled} />
        </Field>
      )}
    </div>
  );
}

export type ImageFormFieldProps = Omit<ImageFieldProps, "value" | "onChange" | "alt" | "onAltChange" | "error" | "altError"> & {
  /** Form field holding the URL. */
  name: string;
  /** Form field holding the alt text (renders the alt input). */
  altName?: string;
};

/**
 * ImageField bound to react-hook-form (inside <Form>):
 *
 *   <ImageFormField name="image_url" altName="image_alt" label="Cover"
 *     upload={storageUploader("projects")} />
 */
export function ImageFormField({ altName, ...props }: ImageFormFieldProps) {
  return altName ? <BoundWithAlt altName={altName} {...props} /> : <Bound {...props} />;
}

type BoundProps = Omit<ImageFormFieldProps, "altName">;

function Bound({ name, ...props }: BoundProps) {
  const { control } = useFormContext();
  const { field } = useController({ control, name });
  return (
    <ImageField
      {...props}
      value={(field.value as string | null) ?? null}
      onChange={field.onChange}
      error={useFieldError(name)}
    />
  );
}

function BoundWithAlt({ name, altName, ...props }: BoundProps & { altName: string }) {
  const { control } = useFormContext();
  const { field } = useController({ control, name });
  const { field: altField } = useController({ control, name: altName });
  return (
    <ImageField
      {...props}
      value={(field.value as string | null) ?? null}
      onChange={field.onChange}
      error={useFieldError(name)}
      alt={(altField.value as string | null) ?? ""}
      onAltChange={altField.onChange}
      altError={useFieldError(altName)}
    />
  );
}
