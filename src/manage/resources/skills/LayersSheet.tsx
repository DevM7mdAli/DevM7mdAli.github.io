import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuArrowDown, LuArrowLeft, LuArrowUp, LuPencil, LuPlus, LuTrash2 } from "react-icons/lu";
import type { Skill, SkillGroup } from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";
import { toast, toastDelete, useConfirm, usePendingDeletes } from "@/manage/components";
import { BilingualField, Form, SlugField, cmsSchema, useForm, z, zodResolver } from "@/manage/form";
import { Button } from "@/manage/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/manage/ui/sheet";
import { Hint } from "@/manage/ui/tooltip";
import { insertLayer, invalidateSkills, isUniqueViolation, orderLayers, patchLayer, removeLayer } from "./api";
import { layerName } from "./layers";

export const LAYER_SCOPE = "skill-groups";

const schema = z.object({
  name_en: cmsSchema.requiredText(40),
  name_ar: cmsSchema.requiredText(40),
  slug: cmsSchema.slug(),
});
type Values = z.infer<typeof schema>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: SkillGroup[];
  skills: Skill[];
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * The six stack layers: rename (EN / AR), reorder, add, and delete when
 * empty. The legacy marquee settings (direction, speed) aren't shown; edits
 * send the stored values back unchanged so the check constraints hold.
 */
export function LayersSheet({ open, onOpenChange, groups, skills, onDirtyChange }: Props) {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language === "ar" ? "ar" : "en";
  const qc = useQueryClient();
  const confirm = useConfirm();
  const pending = usePendingDeletes(LAYER_SCOPE);
  const [editing, setEditing] = useState<SkillGroup | "new" | null>(null);
  const dirtyRef = useRef(false);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => groups.filter((g) => !pending.has(String(g.id))), [groups, pending]);
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of skills) if (s.group_id != null) m.set(s.group_id, (m.get(s.group_id) ?? 0) + 1);
    return m;
  }, [skills]);

  useEffect(() => {
    if (!open) setEditing(null);
  }, [open]);

  const setDirty = (d: boolean) => {
    dirtyRef.current = d;
    onDirtyChange(d);
  };

  const guardDiscard = async () => {
    if (!dirtyRef.current) return true;
    return confirm({
      title: t("common.guard.title"),
      description: t("common.guard.description"),
      cancelLabel: t("common.guard.stay"),
      confirmLabel: t("common.actions.discard"),
      destructive: true,
    });
  };

  const close = async () => {
    if (!(await guardDiscard())) return;
    setDirty(false);
    onOpenChange(false);
  };

  const backToList = async () => {
    if (!(await guardDiscard())) return;
    setDirty(false);
    setEditing(null);
  };

  const reorder = async (from: number, to: number) => {
    if (to < 0 || to >= list.length) return;
    const ids = list.map((g) => g.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    const order = new Map(ids.map((x, i) => [x, i]));
    const previous = qc.getQueryData<SkillGroup[]>(cmsKeys.skillGroups);
    void qc.cancelQueries({ queryKey: cmsKeys.skillGroups });
    qc.setQueryData<SkillGroup[]>(cmsKeys.skillGroups, (old) =>
      old?.map((g) => (order.has(g.id) ? { ...g, sort_order: order.get(g.id)! } : g)),
    );
    setBusy(true);
    try {
      await orderLayers(list.filter((g) => g.sort_order !== order.get(g.id)).map((g) => ({ id: g.id, sort_order: order.get(g.id)! })));
      toast.success(t("skills.layers.reordered"));
    } catch (err) {
      if (previous) qc.setQueryData(cmsKeys.skillGroups, previous);
      toast.error(t("skills.layers.reorderFailed"), { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
      void invalidateSkills(qc);
    }
  };

  const remove = (g: SkillGroup) => {
    const name = layerName(g, lang);
    toastDelete({
      scope: LAYER_SCOPE,
      ids: [g.id],
      message: t("common.delete.deleted", { name }),
      errorMessage: t("common.delete.failed", { name }),
      commit: () => removeLayer(g.id),
      onCommitted: () => invalidateSkills(qc),
    });
  };

  const editingGroup = editing && editing !== "new" ? editing : null;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && void close()}>
      <SheetContent side="end" className="w-full max-w-lg sm:w-[85vw]">
        <header className="flex flex-col gap-1 border-b border-border px-5 pb-4 pe-12 pt-5">
          <span className="cms-label">{t("skills.layers.eyebrow")}</span>
          <SheetTitle className="font-display text-lg font-semibold leading-7 text-foreground">
            {editing === "new" ? t("skills.layers.newTitle") : editingGroup ? t("skills.layers.editTitle") : t("skills.layers.title")}
          </SheetTitle>
          <SheetDescription className="text-13 leading-relaxed text-muted-foreground">{t("skills.layers.description")}</SheetDescription>
        </header>

        {editing ? (
          <LayerForm
            key={editingGroup ? editingGroup.id : "new"}
            group={editingGroup}
            nextOrder={list.length}
            onBack={() => void backToList()}
            onDirtyChange={setDirty}
            onSaved={() => {
              setDirty(false);
              setEditing(null);
            }}
          />
        ) : (
          <>
            <ol className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3" aria-label={t("skills.layers.listLabel")}>
              {list.map((g, i) => {
                const count = counts.get(g.id) ?? 0;
                const name = layerName(g, lang);
                const other = layerName(g, lang === "ar" ? "en" : "ar");
                return (
                  <li key={g.id} className="group/row flex items-center gap-3 rounded-control px-2 py-2 hover:bg-accent">
                    <span className="w-6 shrink-0 text-center font-mono text-2xs tabular-nums text-muted-foreground" aria-hidden>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-13 font-medium text-foreground">{name}</span>
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                        {other !== name && (
                          <>
                            <span className="truncate" lang={lang === "ar" ? "en" : "ar"} dir={lang === "ar" ? "ltr" : "rtl"}>
                              {other}
                            </span>
                            <span aria-hidden>·</span>
                          </>
                        )}
                        <span className="shrink-0">{t("skills.layers.tools", { count })}</span>
                        <span aria-hidden>·</span>
                        <bdi className="truncate font-mono text-2xs">{g.slug}</bdi>
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={busy || i === 0}
                        onClick={() => void reorder(i, i - 1)}
                        aria-label={t("skills.layers.moveUp", { name })}
                      >
                        <LuArrowUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={busy || i === list.length - 1}
                        onClick={() => void reorder(i, i + 1)}
                        aria-label={t("skills.layers.moveDown", { name })}
                      >
                        <LuArrowDown />
                      </Button>
                      <Button variant="ghost" size="icon-xs" onClick={() => setEditing(g)} aria-label={t("skills.layers.edit", { name })}>
                        <LuPencil />
                      </Button>
                      {count > 0 ? (
                        <Hint label={t("skills.layers.notEmpty", { count })}>
                          {/* aria-disabled keeps it focusable so the reason can be read. */}
                          <Button variant="ghost" size="icon-xs" aria-disabled aria-label={t("skills.layers.deleteBlocked", { name, count })} className="pointer-events-auto cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground">
                            <LuTrash2 />
                          </Button>
                        </Hint>
                      ) : (
                        <Button variant="destructive-ghost" size="icon-xs" onClick={() => remove(g)} aria-label={t("skills.layers.delete", { name })}>
                          <LuTrash2 />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            <footer className="flex items-center justify-between gap-2 border-t border-border bg-surface-2/30 px-5 py-3">
              <span className="text-xs text-muted-foreground">{t("skills.layers.orderHint")}</span>
              <Button onClick={() => setEditing("new")}>
                <LuPlus />
                {t("skills.layers.new")}
              </Button>
            </footer>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function LayerForm({
  group,
  nextOrder,
  onBack,
  onDirtyChange,
  onSaved,
}: {
  group: SkillGroup | null;
  nextOrder: number;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation("cms");
  const qc = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name_en: group?.name_en ?? "", name_ar: group?.name_ar ?? "", slug: group?.slug ?? "" },
  });
  const dirty = form.formState.isDirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const save = form.handleSubmit(async (v) => {
    try {
      if (group) {
        await patchLayer(group.id, { ...v, direction: group.direction, speed_s: group.speed_s });
      } else {
        await insertLayer({ ...v, sort_order: nextOrder, direction: "left", speed_s: 42 });
      }
      await invalidateSkills(qc);
      toast.success(group ? t("skills.layers.saved", { name: v.name_en }) : t("skills.layers.created", { name: v.name_en }));
      form.reset(v);
      onSaved();
    } catch (err) {
      if (isUniqueViolation(err)) {
        form.setError("slug", { message: "skills.errors.slugTaken" }, { shouldFocus: true });
        return;
      }
      toast.error(t("skills.layers.saveFailed"), { description: err instanceof Error ? err.message : undefined });
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
          <BilingualField label={t("skills.layers.name")} names={{ en: "name_en", ar: "name_ar" }} required maxLength={40} placeholder={{ en: "Interface", ar: "الواجهات" }} />
          <SlugField name="slug" source="name_en" label={t("skills.layers.slug")} description={t("skills.layers.slugHint")} required />
        </div>
        <footer className="flex items-center gap-2 border-t border-border bg-surface-2/30 px-5 py-3">
          <Button type="button" variant="ghost" onClick={onBack} className="-ms-2">
            <LuArrowLeft className="rtl:-scale-x-100" />
            {t("skills.layers.back")}
          </Button>
          <Button type="submit" className="ms-auto" pending={form.formState.isSubmitting} disabled={!!group && !dirty}>
            {group ? t("common.actions.saveChanges") : t("skills.layers.create")}
          </Button>
        </footer>
      </form>
    </Form>
  );
}
