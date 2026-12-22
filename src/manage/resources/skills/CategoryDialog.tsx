import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuChevronRight, LuTrash2 } from "react-icons/lu";
import type { ProjectCategory } from "@/lib/supabase";
import { toast, useConfirm } from "@/manage/components";
import { BilingualField, Form, SlugField, cmsSchema, useForm, z, zodResolver } from "@/manage/form";
import { isModKey } from "@/manage/lib/platform";
import { Button } from "@/manage/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/manage/ui/dialog";
import { Hint } from "@/manage/ui/tooltip";
import { insertCategory, invalidateCategories, isUniqueViolation, patchCategory } from "./api";
import type { ProjectRef } from "./data";

export type CategoryTarget = { mode: "new" } | { mode: "edit"; category: ProjectCategory };

const makeSchema = (takenSlugs: Set<string>) =>
  z.object({
    name_en: cmsSchema.requiredText(40),
    name_ar: cmsSchema.requiredText(40),
    slug: cmsSchema.slug().refine((v) => !takenSlugs.has(v), "skills.errors.slugTaken"),
  });
type Values = z.infer<ReturnType<typeof makeSchema>>;

type Props = {
  target: CategoryTarget | null;
  onClose: () => void;
  categories: ProjectCategory[];
  usage: Map<number, ProjectRef[]>;
  usageReady: boolean;
  onDelete: (category: ProjectCategory) => void;
  onDirtyChange: (dirty: boolean) => void;
};

export function CategoryDialog({ target, onClose, onDirtyChange, ...rest }: Props) {
  const { t } = useTranslation("cms");
  const confirm = useConfirm();
  const dirtyRef = useRef(false);
  const [shown, setShown] = useState<{ target: CategoryTarget; session: number } | null>(null);

  useEffect(() => {
    if (target) setShown((prev) => ({ target, session: (prev?.session ?? 0) + 1 }));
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

  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-w-xl">
        {current && shown && (
          <CategoryForm
            key={shown.session}
            target={current}
            onClose={onClose}
            requestClose={requestClose}
            dirtyRef={dirtyRef}
            onDirtyChange={onDirtyChange}
            {...rest}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CategoryForm({
  target,
  onClose,
  requestClose,
  dirtyRef,
  onDirtyChange,
  categories,
  usage,
  usageReady,
  onDelete,
}: Omit<Props, "target"> & {
  target: CategoryTarget;
  requestClose: () => Promise<void>;
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const { t } = useTranslation("cms");
  const qc = useQueryClient();
  const editing = target.mode === "edit" ? target.category : null;
  const taken = useMemo(() => new Set(categories.filter((c) => c.id !== editing?.id).map((c) => c.slug)), [categories, editing?.id]);
  const schema = useMemo(() => makeSchema(taken), [taken]);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name_en: editing?.name_en ?? "", name_ar: editing?.name_ar ?? "", slug: editing?.slug ?? "" },
  });
  const dirty = form.formState.isDirty;
  useEffect(() => {
    dirtyRef.current = dirty;
    onDirtyChange(dirty);
  }, [dirty, dirtyRef, onDirtyChange]);

  const projects = editing ? (usage.get(editing.id) ?? []) : [];

  const save = form.handleSubmit(async (v) => {
    try {
      if (editing) await patchCategory(editing.id, v);
      else await insertCategory(v);
      await invalidateCategories(qc);
      form.reset(v);
      dirtyRef.current = false;
      toast.success(editing ? t("skills.categories.saved", { name: v.name_en }) : t("skills.categories.created", { name: v.name_en }));
      onClose();
    } catch (err) {
      if (isUniqueViolation(err)) {
        form.setError("slug", { message: "skills.errors.slugTaken" }, { shouldFocus: true });
        return;
      }
      toast.error(t("skills.categories.saveFailed"), { description: err instanceof Error ? err.message : undefined });
    }
  });

  return (
    <Form {...form}>
      <form
        onSubmit={save}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onKeyDown={(e) => {
          if (isModKey(e) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            if (!form.formState.isSubmitting) void save();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{editing ? t("skills.categories.editTitle") : t("skills.categories.newTitle")}</DialogTitle>
          <DialogDescription>{t("skills.categories.dialogDescription")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-6 py-4">
          <BilingualField
            label={t("skills.categories.name")}
            names={{ en: "name_en", ar: "name_ar" }}
            required
            maxLength={40}
            placeholder={{ en: t("skills.categories.namePlaceholderEn"), ar: t("skills.categories.namePlaceholderAr") }}
          />
          <SlugField name="slug" source="name_en" label={t("skills.categories.slug")} description={t("skills.categories.slugHint")} required />
          {editing && (
            <div className="flex flex-col gap-2">
              <span className="text-13 font-medium text-foreground">{t("skills.categories.usedBy")}</span>
              {!usageReady ? (
                <p className="text-xs text-muted-foreground">{t("common.shell.loading")}</p>
              ) : projects.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t("skills.categories.usedByNone")}</p>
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
            </div>
          )}
        </DialogBody>
        <DialogFooter className="sm:items-center">
          {editing &&
            (projects.length > 0 || !usageReady ? (
              <Hint label={usageReady ? t("skills.categories.inUse", { count: projects.length }) : t("common.shell.loading")}>
                <Button
                  type="button"
                  variant="ghost"
                  aria-disabled
                  className="pointer-events-auto cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground sm:me-auto"
                >
                  <LuTrash2 />
                  {t("common.actions.delete")}
                </Button>
              </Hint>
            ) : (
              <Button type="button" variant="destructive-ghost" onClick={() => onDelete(editing)} className="sm:me-auto">
                <LuTrash2 />
                {t("common.actions.delete")}
              </Button>
            ))}
          <Button type="button" variant="ghost" onClick={() => void requestClose()} disabled={form.formState.isSubmitting}>
            {t("common.actions.cancel")}
          </Button>
          <Button type="submit" pending={form.formState.isSubmitting} disabled={!!editing && !dirty}>
            {editing ? t("common.actions.saveChanges") : t("skills.categories.create")}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
