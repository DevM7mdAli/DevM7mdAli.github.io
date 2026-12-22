import { useEffect, useId, useState } from "react";
import { useDropzone, type FileRejection } from "react-dropzone";
import { useController, useFormContext } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuFileText, LuFileUp, LuLink, LuLoaderCircle, LuReplace, LuTrash2, LuUpload } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { formatBytes, type Uploader } from "@/manage/lib/upload";
import { Field, FieldError, useErrorText, useFieldError } from "@/manage/form";
import { StatusDot, toast } from "@/manage/components";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/manage/ui/tabs";
import { PROFILE_DEFAULTS, fileNameOf, hostOf, isStoredFile, resumeBuilderHost, uploadedAt } from "./model";
import { Notice, OpenLinkButton, isOpenableUrl } from "./parts";

/** The `portfolio-assets` bucket rejects anything over 5 MB. */
const MAX_BYTES = 5 * 1024 * 1024;

type Phase = "idle" | "uploading";

/** Size of an already-uploaded file, read from a HEAD request (best effort). */
function useRemoteSize(url: string | null) {
  return useQuery({
    queryKey: ["cms-file-size", url],
    enabled: Boolean(url),
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const res = await fetch(url!, { method: "HEAD" });
      const len = Number(res.headers.get("content-length"));
      return res.ok && len > 0 ? len : null;
    },
  });
}

/**
 * The resume, bound to `name` in the surrounding <Form>: either a PDF
 * uploaded to storage or any pasted URL. Both write the same column; the
 * status row says which one the site is using.
 */
export function ResumeField({ name, upload, onBusyChange }: { name: string; upload: Uploader; onBusyChange?: (busy: boolean) => void }) {
  const { t, i18n } = useTranslation("cms");
  const { control, register, formState } = useFormContext();
  const { field } = useController({ control, name });
  const value = String(field.value ?? "").trim();
  const errorText = useErrorText()(useFieldError(name));
  const stored = isStoredFile(value);
  const builder = resumeBuilderHost(value || PROFILE_DEFAULTS.resume_url);
  const savedValue = String((formState.defaultValues as Record<string, unknown> | undefined)?.[name] ?? "");

  const [tab, setTab] = useState<"upload" | "link">(() => (value && !stored ? "link" : "upload"));
  const [phase, setPhase] = useState<Phase>("idle");
  const [local, setLocal] = useState<{ url: string; name: string; size: number } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const busy = phase !== "idle";
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  // Form reset (load / discard) can swap the value under us: follow it.
  useEffect(() => {
    if (!value) return;
    setTab(isStoredFile(value) ? "upload" : "link");
  }, [savedValue]); // eslint-disable-line react-hooks/exhaustive-deps

  const info = local && local.url === value ? local : null;
  const remoteSize = useRemoteSize(stored && !info ? value : null);
  const size = info?.size ?? remoteSize.data ?? null;
  const date = stored ? uploadedAt(value) : null;
  const dateLabel = date
    ? date.toLocaleDateString(i18n.language === "ar" ? "ar" : "en-US", { year: "numeric", month: "short", day: "numeric", calendar: "gregory" })
    : null;
  const maxLabel = formatBytes(MAX_BYTES);

  const handleFile = async (file: File) => {
    setLocalError(null);
    setPhase("uploading");
    try {
      const url = await upload(file);
      setLocal({ url, name: file.name, size: file.size });
      field.onChange(url);
      toast.success(t("profile.resume.uploaded"));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setLocalError(t("profile.resume.failed"));
      toast.error(t("profile.resume.failed"), { description: message });
    } finally {
      setPhase("idle");
    }
  };

  const onDrop = (files: File[], rejections: FileRejection[]) => {
    if (rejections.length > 0) {
      const tooBig = rejections[0].errors.some((e) => e.code === "file-too-large");
      setLocalError(tooBig ? t("profile.resume.tooLarge", { size: maxLabel }) : t("profile.resume.rejected"));
      return;
    }
    if (files[0]) void handleFile(files[0]);
  };

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
    maxFiles: 1,
    maxSize: MAX_BYTES,
    disabled: busy,
    noClick: stored,
    noKeyboard: stored,
  });

  const base = `rf${useId().replace(/:/g, "")}`;
  const hintId = `${base}-hint`;
  const errId = localError ? `${base}-err` : undefined;

  const active = value
    ? { variant: "filled" as const, label: stored ? t("profile.resume.activeUpload") : t("profile.resume.activeLink"), detail: stored ? info?.name ?? fileNameOf(value) : hostOf(value) ?? value }
    : { variant: "ring" as const, label: t("profile.resume.activeDefault"), detail: hostOf(PROFILE_DEFAULTS.resume_url) ?? "" };
  const effective = value || PROFILE_DEFAULTS.resume_url;

  return (
    <div className="flex flex-col gap-4">
      {/* What the Resume button opens right now (with unsaved edits). */}
      <div className="flex items-center gap-3 rounded-control border border-border bg-surface-2/40 py-2 pe-2 ps-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="cms-label">{t("profile.resume.active")}</span>
          <span className="flex min-w-0 items-center gap-2">
            <StatusDot variant={active.variant} label={active.label} className="shrink-0 font-medium" />
            {active.detail && (
              <bdi dir="ltr" className="truncate font-mono text-xs text-muted-foreground">
                {active.detail}
              </bdi>
            )}
          </span>
        </div>
        <OpenLinkButton href={isOpenableUrl(effective) ? effective : null} label={t("profile.resume.open")} />
      </div>

      {!value && savedValue && <p className="text-xs text-muted-foreground">{t("profile.resume.removed")}</p>}
      {!value && !savedValue && (
        <p className="text-xs text-muted-foreground">{t("profile.resume.defaultHint", { host: hostOf(PROFILE_DEFAULTS.resume_url) })}</p>
      )}

      {builder && (
        <Notice
          action={
            tab === "link" ? (
              <Button type="button" variant="link" size="sm" className="h-auto text-xs font-medium" onClick={() => setTab("upload")}>
                <LuUpload className="size-3.5" aria-hidden />
                {t("profile.resume.uploadInstead")}
              </Button>
            ) : undefined
          }
        >
          {t("profile.resume.builder", { host: builder })}
        </Notice>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as "upload" | "link")}>
        <TabsList aria-label={t("profile.resume.tabsLabel")}>
          <TabsTrigger value="upload">
            <LuFileUp aria-hidden />
            {t("profile.resume.tabUpload")}
          </TabsTrigger>
          <TabsTrigger value="link">
            <LuLink aria-hidden />
            {t("profile.resume.tabLink")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upload" className="flex flex-col gap-1.5">
          <span id={`${base}-label`} className="sr-only">
            {t("profile.resume.fileLabel")}
          </span>
          <div
            {...getRootProps({
              role: stored ? "group" : "button",
              "aria-labelledby": `${base}-label`,
              "aria-describedby": [hintId, errId].filter(Boolean).join(" "),
              "aria-busy": busy || undefined,
              "aria-invalid": localError ? true : undefined,
            })}
            data-drag-active={isDragActive ? "" : undefined}
            className={cn(
              "cms-dropzone relative overflow-hidden rounded-panel border border-dashed border-input outline-none",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              stored ? "border-solid border-border bg-surface" : "cursor-pointer",
              localError && "border-destructive/60",
              busy && "cursor-default",
            )}
          >
            <input {...getInputProps()} aria-hidden />

            {stored ? (
              <div className="flex items-center gap-3 p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-control border border-border bg-surface-2/60 text-muted-foreground">
                  <LuFileText className="size-[18px]" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <bdi dir="ltr" className="truncate text-13 font-medium text-foreground">
                    {info?.name ?? fileNameOf(value)}
                  </bdi>
                  <span className="flex flex-wrap gap-x-2 font-mono text-2xs text-muted-foreground">
                    <span>PDF</span>
                    {size !== null && <span>· {formatBytes(size)}</span>}
                    {dateLabel && <span>· {t("profile.resume.uploadedOn", { date: dateLabel })}</span>}
                  </span>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={open} disabled={busy}>
                    <LuReplace aria-hidden />
                    <span className="hidden sm:inline">{t("profile.resume.replace")}</span>
                    <span className="sr-only sm:hidden">{t("profile.resume.replace")}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    size="icon-sm"
                    onClick={() => {
                      setLocal(null);
                      field.onChange("");
                    }}
                    disabled={busy}
                    aria-label={t("profile.resume.remove")}
                  >
                    <LuTrash2 aria-hidden />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-5 text-center">
                <span className="grid size-10 place-items-center rounded-full border border-border bg-surface text-muted-foreground">
                  <LuFileUp className="size-[18px]" aria-hidden />
                </span>
                <span className="text-13 font-medium text-foreground">{isDragActive ? t("profile.resume.dropActive") : t("profile.resume.drop")}</span>
              </div>
            )}

            {isDragActive && stored && (
              <div className="absolute inset-0 grid place-items-center bg-background/75 text-13 font-medium backdrop-blur-sm">
                {t("profile.resume.dropActive")}
              </div>
            )}

            {busy && (
              <div className="absolute inset-0 flex flex-col justify-end gap-2 bg-background/80 p-3 backdrop-blur-[2px]" role="status" aria-live="polite">
                <span className="flex items-center gap-2 text-xs font-medium">
                  <LuLoaderCircle className="size-3.5 animate-spin" aria-hidden />
                  {t("profile.resume.uploading")}
                </span>
                <span className="relative h-1 overflow-hidden rounded-full bg-foreground/10">
                  <span className="cms-progress-indeterminate absolute inset-y-0 start-0 w-2/5 bg-foreground" />
                </span>
              </div>
            )}
          </div>
          <p id={hintId} className="flex flex-wrap gap-x-2 text-xs leading-5 text-muted-foreground">
            <span>{t("profile.resume.constraints", { size: maxLabel })}</span>
            {value && !stored && <span>· {t("profile.resume.replacesLink", { host: hostOf(value) ?? value })}</span>}
          </p>
          <FieldError id={errId}>{localError}</FieldError>
        </TabsContent>

        <TabsContent value="link">
          <Field name={name} label={t("profile.resume.linkLabel")} description={t("profile.resume.linkDescription")}>
            {(c) => (
              <div className="flex gap-2">
                <Input {...c} type="url" inputMode="url" dir="ltr" placeholder={PROFILE_DEFAULTS.resume_url} {...register(name)} />
                <OpenLinkButton href={value} label={t("profile.fields.openNamed", { name: t("profile.resume.linkLabel") })} />
              </div>
            )}
          </Field>
        </TabsContent>
      </Tabs>
      {tab === "upload" && errorText && <FieldError>{errorText}</FieldError>}
    </div>
  );
}
