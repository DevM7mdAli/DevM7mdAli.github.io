import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuChevronRight, LuLoaderCircle, LuTrash2, LuUpload, LuX } from "react-icons/lu";
import SkillIcon from "@/components/Skills/SkillIcon";
import { iconRegistry, iconRegistryKeys } from "@/lib/iconRegistry";
import type { Skill, SkillGroup } from "@/lib/supabase";
import { cn } from "@/manage/lib/cn";
import { isModKey } from "@/manage/lib/platform";
import { storageUploader } from "@/manage/lib/upload";
import { toast, useConfirm } from "@/manage/components";
import { Controller, Field, Form, cmsSchema, useForm, useWatch, z, zodResolver } from "@/manage/form";
import { Badge } from "@/manage/ui/badge";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/manage/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/manage/ui/sheet";
import { Switch } from "@/manage/ui/switch";
import { insertSkill, invalidateSkills, patchSkill } from "./api";
import { keyOfGroup, groupOfKey, UNGROUPED } from "./board";
import type { ProjectRef } from "./data";
import { IconPicker } from "./IconPicker";
import { layerName } from "./layers";

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const DEFAULT_COLOR = "#94a3b8";
const MAX_ICON_MB = 2;

function makeSchema(takenNames: Set<string>) {
  return z
    .object({
      name: cmsSchema
        .requiredText(60)
        .refine((v) => !takenNames.has(v.trim().toLowerCase()), "skills.errors.duplicateName"),
      group: z.string(),
      icon_key: z.string().trim(),
      icon_url: cmsSchema.optionalUrl(),
      color: z.string().trim().regex(HEX, "skills.errors.color"),
      is_visible: z.boolean(),
    })
    .superRefine((v, ctx) => {
      if (!v.icon_key && !v.icon_url) {
        ctx.addIssue({ code: "custom", path: ["icon_key"], message: "skills.errors.iconRequired" });
      } else if (v.icon_key && !(v.icon_key in iconRegistry) && !v.icon_url) {
        ctx.addIssue({
          code: "custom",
          path: ["icon_key"],
          message: `skills.errors.unknownKey|${JSON.stringify({ key: v.icon_key })}`,
        });
      }
    });
}
type Values = z.infer<ReturnType<typeof makeSchema>>;

export type SkillSheetTarget = { mode: "new"; groupId: number | null } | { mode: "edit"; skill: Skill };

type Props = {
  target: SkillSheetTarget | null;
  onClose: () => void;
  skills: Skill[];
  groups: SkillGroup[];
  usage: Map<string, ProjectRef[]>;
  usageReady: boolean;
  onDelete: (skill: Skill) => void;
  /** Reports unsaved edits so the page's route guard can block navigation. */
  onDirtyChange: (dirty: boolean) => void;
};

function toValues(target: SkillSheetTarget | null): Values {
  if (target?.mode === "edit") {
    const s = target.skill;
    return {
      name: s.name,
      group: keyOfGroup(s.group_id),
      icon_key: s.icon_key ?? "",
      icon_url: s.icon_url ?? "",
      color: HEX.test(s.color) ? s.color : DEFAULT_COLOR,
      is_visible: s.is_visible,
    };
  }
  return {
    name: "",
    group: keyOfGroup(target?.groupId ?? null),
    icon_key: "",
    icon_url: "",
    color: DEFAULT_COLOR,
    is_visible: true,
  };
}

/**
 * Add / edit one skill in a side sheet. The board stays visible behind it,
 * so the layer you're adding to is still in view.
 */
export function SkillSheet(props: Props) {
  const { target, onClose, onDirtyChange } = props;
  const confirm = useConfirm();
  const { t } = useTranslation("cms");
  const dirtyRef = useRef(false);

  // Keep the last record on screen while the sheet animates out, and give
  // every opening a fresh form (no stale edits from a discarded session).
  const [shown, setShown] = useState<{ target: SkillSheetTarget; session: number } | null>(null);
  useEffect(() => {
    if (target) setShown((prev) => ({ target, session: prev && prev.target === target ? prev.session : (prev?.session ?? 0) + 1 }));
    else {
      dirtyRef.current = false;
      onDirtyChange(false);
    }
  }, [target, onDirtyChange]);

  const requestClose = async () => {
    if (dirtyRef.current) {
      const ok = await confirm({
        title: t("common.guard.title"),
        description: t("common.guard.description"),
        cancelLabel: t("common.guard.stay"),
        confirmLabel: t("common.actions.discard"),
        destructive: true,
      });
      if (!ok) return;
    }
    onClose();
  };

  const current = target ?? shown?.target ?? null;
  const title = current?.mode === "edit" ? t("skills.sheet.editTitle") : t("skills.sheet.newTitle");

  return (
    <Sheet open={target !== null} onOpenChange={(o) => !o && void requestClose()}>
      <SheetContent side="end" className="w-full max-w-lg sm:w-[85vw]">
        {current && shown && (
          <SkillForm key={shown.session} {...props} target={current} title={title} dirtyRef={dirtyRef} requestClose={requestClose} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function SkillForm({
  target,
  onClose,
  skills,
  groups,
  usage,
  usageReady,
  onDelete,
  onDirtyChange,
  title,
  dirtyRef,
  requestClose,
}: Props & {
  target: SkillSheetTarget;
  title: string;
  dirtyRef: React.MutableRefObject<boolean>;
  requestClose: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language === "ar" ? "ar" : "en";
  const qc = useQueryClient();
  const editing = target.mode === "edit" ? target.skill : null;
  const uid = useId().replace(/:/g, "");

  const taken = useMemo(
    () => new Set(skills.filter((s) => s.id !== editing?.id).map((s) => s.name.trim().toLowerCase())),
    [skills, editing?.id],
  );
  const schema = useMemo(() => makeSchema(taken), [taken]);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(target) });
  const { control, register, formState, setValue } = form;
  const watched = useWatch({ control });
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const dirty = formState.isDirty;
  useEffect(() => {
    dirtyRef.current = dirty;
    onDirtyChange(dirty);
  }, [dirty, dirtyRef, onDirtyChange]);
  useEffect(
    () => () => {
      dirtyRef.current = false;
      onDirtyChange(false);
    },
    [dirtyRef, onDirtyChange],
  );

  const projects = editing ? (usage.get(editing.id) ?? []) : [];

  const preview: Skill = {
    id: "preview",
    name: watched.name?.trim() || "?",
    group_id: null,
    icon_key: watched.icon_key?.trim() || null,
    icon_url: watched.icon_url?.trim() || null,
    color: HEX.test(watched.color ?? "") ? watched.color! : DEFAULT_COLOR,
    sort_order: 0,
    is_visible: true,
  };
  const source =
    preview.icon_key && preview.icon_key in iconRegistry
      ? t("skills.sheet.sourceRegistry", { key: preview.icon_key })
      : preview.icon_url
        ? t("skills.sheet.sourceUpload")
        : t("skills.sheet.sourceNone");

  const save = form.handleSubmit(async (v) => {
    const groupId = groupOfKey(v.group);
    const sameLayer = editing && keyOfGroup(editing.group_id) === v.group;
    // New skills, and skills moved to another layer here, go to the end of it.
    const endOfLayer =
      skills.filter((s) => keyOfGroup(s.group_id) === v.group && s.id !== editing?.id).reduce((m, s) => Math.max(m, s.sort_order), -1) + 1;
    const payload = {
      name: v.name.trim(),
      group_id: groupId,
      icon_key: v.icon_key.trim() || null,
      icon_url: v.icon_url.trim() || null,
      color: v.color.trim(),
      is_visible: v.is_visible,
      sort_order: sameLayer ? editing.sort_order : endOfLayer,
    };
    try {
      if (editing) await patchSkill(editing.id, payload);
      else await insertSkill(payload);
      await invalidateSkills(qc);
      form.reset(v);
      dirtyRef.current = false;
      toast.success(editing ? t("skills.sheet.saved", { name: payload.name }) : t("skills.sheet.created", { name: payload.name }));
      onClose();
    } catch (err) {
      toast.error(t("skills.sheet.saveFailed"), { description: err instanceof Error ? err.message : undefined });
    }
  });

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/svg+xml", "image/png"].includes(file.type)) {
      toast.error(t("skills.sheet.uploadType"));
      return;
    }
    if (file.size > MAX_ICON_MB * 1024 * 1024) {
      toast.error(t("skills.sheet.uploadTooLarge", { size: `${MAX_ICON_MB} MB` }));
      return;
    }
    setUploading(true);
    try {
      const url = await storageUploader("skills")(file);
      setValue("icon_url", url, { shouldDirty: true, shouldValidate: formState.isSubmitted });
    } catch (err) {
      toast.error(t("common.form.image.failed"), { description: err instanceof Error ? err.message : undefined });
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const pending = formState.isSubmitting;
  const colorValid = HEX.test(watched.color ?? "");

  return (
    <Form {...form}>
      <form
        onSubmit={save}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onKeyDown={(e) => {
          if (isModKey(e) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            if (!pending && !uploading) void save();
          }
        }}
      >
        <header className="flex flex-col gap-1 border-b border-border px-5 pb-4 pe-12 pt-5">
          <span className="cms-label">{t("skills.sheet.eyebrow")}</span>
          <SheetTitle className="font-display text-lg font-semibold leading-7 text-foreground">{title}</SheetTitle>
          <SheetDescription className="text-13 leading-relaxed text-muted-foreground">{t("skills.sheet.description")}</SheetDescription>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
          {/* Live preview: resolves exactly as the site does (registry → upload → letters). */}
          <div className="flex items-center gap-4 rounded-panel border border-border bg-surface-2/40 p-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-control border border-border bg-background">
              <SkillIcon skill={preview} size={30} />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-display text-base font-semibold text-foreground">
                <bdi>{watched.name?.trim() || t("skills.sheet.untitled")}</bdi>
              </span>
              <span className="truncate text-2xs ltr:font-mono text-muted-foreground">
                {source}
              </span>
              {editing && usageReady && (
                <span className="text-xs text-muted-foreground">
                  {projects.length > 0 ? t("skills.tile.usedIn", { count: projects.length }) : t("skills.tile.notShipped")}
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="name" label={t("skills.fields.name")} required>
              <Input {...register("name")} placeholder={t("skills.fields.namePlaceholder")} autoComplete="off" autoFocus={!editing} dir="auto" />
            </Field>
            <Field name="group" label={t("skills.fields.layer")}>
              {(c) => (
                <Controller
                  control={control}
                  name="group"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger {...c} onBlur={field.onBlur}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {groups.map((g, i) => (
                          <SelectItem key={g.id} value={String(g.id)}>
                            <span className="me-2 font-mono text-2xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                            {layerName(g, lang)}
                          </SelectItem>
                        ))}
                        <SelectSeparator />
                        <SelectItem value={UNGROUPED}>{t("skills.board.ungrouped")}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </Field>
          </div>

          <Field name="icon_key" label={t("skills.fields.icon")} description={t("skills.fields.iconHint")}>
            {(c) => (
              <Controller
                control={control}
                name="icon_key"
                render={({ field }) => (
                  <IconPicker
                    {...c}
                    ref={field.ref}
                    value={field.value}
                    color={preview.color}
                    onChange={(k) => {
                      field.onChange(k);
                      if (formState.isSubmitted) void form.trigger("icon_key");
                    }}
                  />
                )}
              />
            )}
          </Field>

          <Field name="icon_url" label={t("skills.fields.customIcon")} optional description={t("skills.fields.customIconHint")}>
            {(c) => (
              <div className="flex items-center gap-2">
                <Input {...c} {...register("icon_url")} dir="ltr" placeholder="https://…/icon.svg" className="min-w-0 flex-1 font-mono text-xs" />
                {watched.icon_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("skills.fields.removeCustomIcon")}
                    onClick={() => setValue("icon_url", "", { shouldDirty: true, shouldValidate: formState.isSubmitted })}
                  >
                    <LuX />
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} disabled={uploading}>
                  {uploading ? <LuLoaderCircle className="animate-spin" aria-hidden /> : <LuUpload aria-hidden />}
                  {uploading ? t("common.form.image.uploading") : t("skills.fields.upload")}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/svg+xml,image/png"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  onChange={(e) => void onUpload(e.target.files?.[0])}
                />
              </div>
            )}
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="color" label={t("skills.fields.color")} description={t("skills.fields.colorHint")}>
              {(c) => (
                <div className="flex items-center gap-2">
                  <label
                    className="relative grid size-9 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-control border border-input"
                    style={{ background: colorValid ? watched.color : "transparent" }}
                  >
                    <span className="sr-only">{t("skills.fields.colorPicker")}</span>
                    <input
                      type="color"
                      value={colorValid && watched.color!.length === 7 ? watched.color : DEFAULT_COLOR}
                      onChange={(e) => setValue("color", e.target.value, { shouldDirty: true, shouldValidate: formState.isSubmitted })}
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                  </label>
                  <Input {...c} {...register("color")} dir="ltr" className="font-mono text-xs" spellCheck={false} />
                </div>
              )}
            </Field>
            <Field name="is_visible" label={t("skills.fields.visible")} description={t("skills.fields.visibleHint")}>
              {(c) => (
                <Controller
                  control={control}
                  name="is_visible"
                  render={({ field }) => (
                    <div className="flex h-9 items-center gap-3">
                      <Switch {...c} checked={field.value} onCheckedChange={field.onChange} />
                      <span className="text-13 text-foreground">{field.value ? t("skills.fields.shown") : t("common.status.hidden")}</span>
                    </div>
                  )}
                />
              )}
            </Field>
          </div>

          {editing && (
            <section aria-labelledby={`${uid}-used`} className="flex flex-col gap-2">
              <h3 id={`${uid}-used`} className="text-13 font-medium text-foreground">
                {t("skills.sheet.usedInTitle")}
              </h3>
              {!usageReady ? (
                <p className="text-xs text-muted-foreground">{t("common.shell.loading")}</p>
              ) : projects.length === 0 ? (
                <p className="text-xs leading-5 text-muted-foreground">{t("skills.sheet.usedInNone")}</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {projects.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/manage/projects/${p.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-foreground outline-none transition-colors hover:border-border-strong hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <bdi>{p.title}</bdi>
                        <LuChevronRight className="size-3 text-muted-foreground rtl:-scale-x-100" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <details className="group/adv rounded-panel border border-border">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-panel px-4 py-3 text-13 font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              {t("skills.sheet.advanced")}
              <LuChevronRight className="size-4 text-muted-foreground transition-transform group-open/adv:rotate-90 rtl:-scale-x-100 rtl:group-open/adv:-rotate-90" aria-hidden />
            </summary>
            <div className="flex flex-col gap-4 border-t border-border px-4 py-4">
              <Field id={`${uid}-rawkey`} label={t("skills.fields.iconKey")} description={t("skills.fields.iconKeyHint")}>
                <Input {...register("icon_key")} list={`${uid}-keys`} dir="ltr" className="font-mono text-xs" placeholder="SiTypescript" spellCheck={false} />
              </Field>
              <datalist id={`${uid}-keys`}>
                {iconRegistryKeys.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
              {editing && (
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {t("skills.sheet.position")}
                  <Badge variant="mono">{editing.sort_order}</Badge>
                  <span>{t("skills.sheet.positionHint")}</span>
                </p>
              )}
            </div>
          </details>
        </div>

        <footer className="flex items-center gap-2 border-t border-border bg-surface-2/30 px-5 py-3">
          {editing && (
            <Button type="button" variant="destructive-ghost" size="sm" onClick={() => onDelete(editing)} className="-ms-2">
              <LuTrash2 />
              {t("common.actions.delete")}
            </Button>
          )}
          <span className="ms-auto hidden text-xs text-muted-foreground sm:inline">{dirty ? t("common.saveBar.unsaved") : ""}</span>
          <Button type="button" variant="ghost" onClick={() => void requestClose()} disabled={pending} className={cn(!dirty && "ms-auto sm:ms-0")}>
            {t("common.actions.cancel")}
          </Button>
          <Button type="submit" pending={pending} disabled={uploading || (!!editing && !dirty)}>
            {editing ? t("common.actions.saveChanges") : t("skills.sheet.create")}
          </Button>
        </footer>
      </form>
    </Form>
  );
}
