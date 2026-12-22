import { useCallback, useId, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuBriefcase, LuCircleAlert, LuExternalLink, LuEye, LuFolderGit2, LuRotateCcw, LuTrash2 } from "react-icons/lu";
import { createExperience, deleteExperience, updateExperience, type Experience, type ExperiencePayload } from "@/lib/supabase";
import { EmptyState, Page, PageHeader, StatusDot, toast, toastDelete, useConfirm, usePendingDeletes } from "@/manage/components";
import {
  BilingualField,
  Controller,
  Field,
  Form,
  ImageFormField,
  SaveBar,
  SlugField,
  useForm,
  useFormContext,
  useUnsavedChangesGuard,
  useWatch,
  zodResolver,
} from "@/manage/form";
import { storageUploader } from "@/manage/lib/upload";
import { usePageCrumb } from "@/manage/shell/ShellContext";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Label } from "@/manage/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/manage/ui/sheet";
import { Skeleton } from "@/manage/ui/skeleton";
import { Switch } from "@/manage/ui/switch";
import { ExperiencePreview, type PreviewLang } from "./ExperiencePreview";
import { MonthField } from "./MonthField";
import {
  SCOPE,
  displayName,
  emptyValues,
  experienceSchema,
  formatDuration,
  invalidateExperienceQueries,
  isCompleteMonth,
  monthsBetween,
  payloadToValues,
  toPayload,
  toValues,
  useAdminExperiences,
  useLinkedProjectCounts,
  type ExperienceValues,
} from "./model";

const LIST = "/manage/experience";

/** Logos are often SVG; ImageField passes SVG through untouched. */
const LOGO_ACCEPT = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "image/svg+xml": [".svg"],
};

/** `location.state` from the list's "New role at this company". */
type NewState = { fromId?: string } | null;

/**
 * /manage/experience/new and /manage/experience/:id. Keyed by id so moving
 * from "new" to the created record (same element, new route) starts fresh.
 */
export default function ExperienceEditorPage() {
  const { id } = useParams();
  return <EditorRoute key={id ?? "new"} id={id} />;
}

function EditorRoute({ id }: { id?: string }) {
  const { t, i18n } = useTranslation("cms");
  const location = useLocation();
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminExperiences();
  const pendingDeletes = usePendingDeletes(SCOPE);
  const lang = i18n.language === "ar" ? "ar" : "en";
  // A role waiting out its undo window reads as gone: editing it would be
  // lost when the delete commits.
  const record = id && !pendingDeletes.has(id) ? data?.find((e) => e.id === id) : undefined;
  usePageCrumb(record ? displayName(t, record, lang) : null);

  if (isLoading) return <EditorSkeleton />;

  if (isError) {
    return (
      <Page>
        <EmptyState
          className="mt-10"
          icon={LuCircleAlert}
          titleAs="h1"
          title={t("experiences.list.loadFailed")}
          description={<span className="font-mono text-xs">{error instanceof Error ? error.message : null}</span>}
          action={
            <Button variant="outline" onClick={() => refetch()} pending={isFetching}>
              <LuRotateCcw />
              {t("common.actions.retry")}
            </Button>
          }
        />
      </Page>
    );
  }

  if (id && !record) {
    return (
      <Page>
        <EmptyState
          className="mt-10"
          icon={LuBriefcase}
          titleAs="h1"
          label={t("common.notFound.label")}
          title={t("experiences.editor.notFound.title")}
          description={t("experiences.editor.notFound.description")}
          action={
            <Button variant="outline" asChild>
              <Link to={LIST}>
                <LuArrowLeft className="rtl:-scale-x-100" />
                {t("experiences.editor.notFound.back")}
              </Link>
            </Button>
          }
        />
      </Page>
    );
  }

  let initial: ExperienceValues = record ? toValues(record) : emptyValues;
  if (!record) {
    // "New role at this company": carry over the company, not the role.
    const from = (location.state as NewState)?.fromId;
    const source = from ? data?.find((e) => e.id === from) : undefined;
    if (source) {
      initial = {
        ...emptyValues,
        company_name: source.company_name,
        company_logo_url: source.company_logo_url || null,
        location_en: source.location_en ?? "",
        location_ar: source.location_ar ?? "",
      };
    }
  }

  return <Editor record={record} initial={initial} all={data ?? []} />;
}

function Editor({ record, initial, all }: { record?: Experience; initial: ExperienceValues; all: Experience[] }) {
  const { t, i18n } = useTranslation("cms");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const uiLang: PreviewLang = i18n.language === "ar" ? "ar" : "en";
  const [previewLang, setPreviewLang] = useState<PreviewLang>(uiLang);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { counts, projects } = useLinkedProjectCounts();
  const isNew = !record;

  const takenSlugs = useMemo(() => new Set(all.filter((e) => e.id !== record?.id).map((e) => e.slug)), [all, record?.id]);
  const schema = useMemo(() => experienceSchema(takenSlugs), [takenSlugs]);
  const form = useForm<ExperienceValues>({ resolver: zodResolver(schema), defaultValues: initial });
  const { isDirty, isSubmitted, errors } = form.formState;
  const guard = useUnsavedChangesGuard(isDirty);

  const mutation = useMutation({
    mutationFn: async (payload: ExperiencePayload): Promise<{ id: string }> => {
      if (record) {
        await updateExperience(record.id, payload);
        return { id: record.id };
      }
      return (await createExperience(payload)) as { id: string };
    },
  });

  const save = form.handleSubmit(async (values) => {
    const payload = toPayload(values);
    try {
      const row = await mutation.mutateAsync(payload);
      await invalidateExperienceQueries(queryClient);
      form.reset(payloadToValues(payload));
      if (isNew) {
        toast.success(t("experiences.editor.created"));
        guard.skipNext();
        navigate(`${LIST}/${row.id}`, { replace: true });
      } else {
        toast.success(t("experiences.editor.saved"));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // A slug taken between loading and saving: point at the field.
      if (/experiences_slug_key|duplicate key/i.test(message)) {
        form.setError("slug", { message: "experiences.editor.errors.slugTaken" }, { shouldFocus: true });
      }
      toast.error(t("experiences.editor.saveFailed"), { description: message });
    }
  });

  // Cross-field rules (end ≥ start, end needed unless current) live on
  // `end`; re-check it when its inputs change, once the user has tried saving.
  const recheckEnd = useCallback(() => {
    if (form.formState.isSubmitted) void form.trigger("end");
  }, [form]);

  const linked = record ? (counts.get(record.id) ?? 0) : 0;
  const name = record ? displayName(t, record, uiLang) : "";

  const remove = async () => {
    if (!record) return;
    if (linked > 0) {
      const ok = await confirm({
        title: t("experiences.delete.title", { name }),
        description: `${t("experiences.delete.linked", { count: linked })} ${t("experiences.delete.description")}`,
        confirmLabel: t("common.actions.delete"),
        destructive: true,
      });
      if (!ok) return;
    }
    guard.skipNext();
    navigate(LIST);
    toastDelete({
      scope: SCOPE,
      ids: [record.id],
      message: t("common.delete.deleted", { name }),
      errorMessage: t("common.delete.failed", { name }),
      commit: () => deleteExperience(record.id),
      onCommitted: () => invalidateExperienceQueries(queryClient),
    });
  };

  const hasErrors = isSubmitted && Object.keys(errors).length > 0;

  return (
    <Page>
      <PageHeader
        label={t("common.nav.experience")}
        title={isNew ? t("experiences.editor.newTitle") : name}
        description={isNew ? t("experiences.editor.newDescription") : t("experiences.editor.editDescription")}
        meta={
          record ? (
            <StatusDot
              variant={record.is_current ? "filled" : "ring"}
              size={7}
              label={record.is_current ? t("experiences.current") : t("experiences.past")}
              className="cms-label"
            />
          ) : undefined
        }
        actions={
          <>
            <Button variant="outline" size="sm" className="xl:hidden" onClick={() => setPreviewOpen(true)}>
              <LuEye />
              {t("experiences.actions.preview")}
            </Button>
            {record && (
              <Button variant="outline" size="sm" asChild>
                <a href={`/experience/${record.slug}`} target="_blank" rel="noreferrer">
                  <LuExternalLink className="rtl:-scale-x-100" />
                  {t("experiences.actions.viewOnSite")}
                  <span className="sr-only"> {t("common.shell.opensInNewTab")}</span>
                </a>
              </Button>
            )}
            {record && (
              <Button variant="destructive-ghost" size="sm" onClick={remove}>
                <LuTrash2 />
                {t("experiences.actions.delete")}
              </Button>
            )}
          </>
        }
      />

      <Form {...form}>
        <form onSubmit={save} noValidate className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8 2xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <Section id="exp-role" title={t("experiences.editor.sections.role")} hint={t("experiences.editor.sections.roleHint")}>
              <BilingualField
                label={t("experiences.editor.fields.role")}
                names={{ en: "role_en", ar: "role_ar" }}
                maxLength={120}
                description={t("experiences.editor.fields.roleHint")}
                placeholder={{ en: t("experiences.editor.fields.rolePlaceholderEn"), ar: t("experiences.editor.fields.rolePlaceholderAr") }}
              />
              <Field name="company_name" label={t("experiences.editor.fields.company")} description={t("experiences.editor.fields.companyHint")} required>
                <Input {...form.register("company_name")} placeholder={t("experiences.editor.fields.companyPlaceholder")} dir="auto" autoComplete="organization" />
              </Field>
              <SlugField
                name="slug"
                source={["company_name", "role_en"]}
                label={t("experiences.editor.fields.slug")}
                prefix="/experience/"
                required
                autoLabel={t("experiences.editor.fields.slugAuto")}
                resyncLabel={t("experiences.editor.fields.slugResync")}
              />
            </Section>

            <Section id="exp-period" title={t("experiences.editor.sections.period")} hint={t("experiences.editor.sections.periodHint")}>
              <PeriodFields onChange={recheckEnd} />
            </Section>

            <Section id="exp-details" title={t("experiences.editor.sections.details")} hint={t("experiences.editor.sections.detailsHint")}>
              <BilingualField
                label={t("experiences.editor.fields.description")}
                names={{ en: "description_en", ar: "description_ar" }}
                multiline
                rows={5}
                maxLength={1500}
                description={t("experiences.editor.fields.descriptionHint")}
                placeholder={{ en: t("experiences.editor.fields.descriptionPlaceholderEn"), ar: t("experiences.editor.fields.descriptionPlaceholderAr") }}
              />
              <BilingualField
                label={t("experiences.editor.fields.location")}
                names={{ en: "location_en", ar: "location_ar" }}
                maxLength={120}
                placeholder={{ en: t("experiences.editor.fields.locationPlaceholderEn"), ar: t("experiences.editor.fields.locationPlaceholderAr") }}
              />
            </Section>

            <Section id="exp-company" title={t("experiences.editor.sections.company")} hint={t("experiences.editor.sections.companyHint")}>
              <LogoFields onBusyChange={setUploading} />
            </Section>

            {record && (
              <LinkedProjects projects={projects.filter((p) => p.experience_id === record.id)} className="xl:hidden" />
            )}

            <SaveBar
              dirty={isDirty}
              pending={mutation.isPending}
              disabled={uploading}
              alwaysVisible={isNew}
              onSave={save}
              onDiscard={() => form.reset()}
              saveLabel={isNew ? t("experiences.editor.create") : undefined}
              message={hasErrors ? t("common.form.errorSummary") : undefined}
            />
          </div>

          <aside className="hidden xl:sticky xl:top-[4.5rem] xl:flex xl:flex-col xl:gap-6">
            <LivePreview id={record?.id} all={all} lang={previewLang} onLangChange={setPreviewLang} />
            {record && <LinkedProjects projects={projects.filter((p) => p.experience_id === record.id)} />}
          </aside>

          <Sheet open={previewOpen} onOpenChange={setPreviewOpen}>
            <SheetContent side="end" className="w-[92vw] max-w-md gap-4 overflow-y-auto p-5">
              <div className="flex flex-col gap-1 pe-10">
                <SheetTitle className="font-display text-base font-semibold">{t("experiences.preview.title")}</SheetTitle>
                <SheetDescription className="text-13 text-muted-foreground">{t("experiences.preview.description")}</SheetDescription>
              </div>
              <LivePreview id={record?.id} all={all} lang={previewLang} onLangChange={setPreviewLang} />
            </SheetContent>
          </Sheet>

          {guard.dialog}
        </form>
      </Form>
    </Page>
  );
}

/* ── Pieces ──────────────────────────────────────────────── */

function Section({ id, title, hint, children }: { id: string; title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-panel border border-border bg-card shadow-panel">
      <header className="flex flex-col gap-1 border-b border-border px-4 py-3 sm:px-5">
        <h2 id={id} className="cms-label">
          {title}
        </h2>
        {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
      </header>
      <div className="flex flex-col gap-6 p-4 sm:p-5">{children}</div>
    </section>
  );
}

function PeriodFields({ onChange }: { onChange: () => void }) {
  const { t } = useTranslation("cms");
  const { control } = useFormContext<ExperienceValues>();
  const [start, end, current] = useWatch({ control, name: ["start", "end", "is_current"] });
  const duration = current || isCompleteMonth(end) ? formatDuration(t, monthsBetween(start, current ? null : end)) : "";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <MonthField name="start" label={t("experiences.editor.fields.start")} required onValueChange={onChange} />
        <MonthField
          name="end"
          label={t("experiences.editor.fields.end")}
          required={!current}
          disabled={current}
          onValueChange={onChange}
          description={current ? t("experiences.editor.fields.endWhileCurrent") : undefined}
        />
      </div>
      <Controller
        control={control}
        name="is_current"
        render={({ field }) => (
          <div className="flex items-start gap-3 rounded-control border border-border bg-surface-2/30 p-3">
            <Switch
              id="exp-current"
              checked={field.value}
              onCheckedChange={(v) => {
                field.onChange(v);
                onChange();
              }}
              onBlur={field.onBlur}
              ref={field.ref}
              aria-describedby="exp-current-hint"
              className="mt-0.5"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Label htmlFor="exp-current">{t("experiences.editor.fields.current")}</Label>
              <p id="exp-current-hint" className="text-xs leading-5 text-muted-foreground">
                {t("experiences.editor.fields.currentHint")}
              </p>
            </div>
          </div>
        )}
      />
      {duration && (
        <p className="font-mono text-xs text-muted-foreground" aria-live="polite">
          {t("experiences.editor.fields.duration", { duration })}
        </p>
      )}
    </>
  );
}

function LogoFields({ onBusyChange }: { onBusyChange: (busy: boolean) => void }) {
  const { t } = useTranslation("cms");
  const { control } = useFormContext<ExperienceValues>();
  const url = useWatch({ control, name: "company_logo_url" });
  // Existing logos are mostly hot-linked from elsewhere; show the URL field
  // straight away for those so the source stays visible and editable.
  const isExternal = Boolean(url && !/\/storage\/v1\/object\/public\//.test(url));
  const [showUrl, setShowUrl] = useState(isExternal);

  return (
    <div className="flex flex-col gap-5">
      <ImageFormField
        name="company_logo_url"
        label={t("experiences.editor.fields.logo")}
        description={t("experiences.editor.fields.logoHint")}
        upload={storageUploader("companies")}
        aspect="square"
        fit="contain"
        altRequired={false}
        accept={LOGO_ACCEPT}
        compress={{ maxWidthOrHeight: 512, maxSizeMB: 0.4 }}
        onBusyChange={onBusyChange}
        frameClassName="w-36"
      />
      {showUrl ? (
        <Field name="company_logo_url" label={t("experiences.editor.fields.logoUrl")} description={t("experiences.editor.fields.logoUrlHint")} optional>
          {(c) => (
            <Controller
              control={control}
              name="company_logo_url"
              render={({ field }) => (
                <Input
                  {...c}
                  ref={field.ref}
                  name={field.name}
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value.trim() ? e.target.value : null)}
                  onBlur={field.onBlur}
                  dir="ltr"
                  type="url"
                  inputMode="url"
                  spellCheck={false}
                  placeholder="https://"
                  className="font-mono text-xs"
                />
              )}
            />
          )}
        </Field>
      ) : (
        <Button type="button" variant="link" size="sm" className="self-start text-xs" onClick={() => setShowUrl(true)}>
          {t("experiences.editor.fields.useUrl")}
        </Button>
      )}
    </div>
  );
}

function LivePreview(props: { id?: string; all: Experience[]; lang: PreviewLang; onLangChange: (l: PreviewLang) => void }) {
  const { control } = useFormContext<ExperienceValues>();
  const values = useWatch({ control }) as ExperienceValues;
  return <ExperiencePreview values={{ ...emptyValues, ...values }} {...props} />;
}

function LinkedProjects({ projects, className }: { projects: { id: string; title?: string; title_en?: string; title_ar?: string }[]; className?: string }) {
  const { t, i18n } = useTranslation("cms");
  const ar = i18n.language === "ar";
  const titleId = `exp-linked-${useId().replace(/:/g, "")}`;
  return (
    <section aria-labelledby={titleId} className={`flex flex-col gap-2 ${className ?? ""}`}>
      <h2 id={titleId} className="cms-label">
        {t("experiences.editor.linkedProjects")}
      </h2>
      {projects.length === 0 ? (
        <p className="text-xs leading-5 text-muted-foreground">{t("experiences.editor.linkedProjectsNone")}</p>
      ) : (
        <ul className="flex flex-col overflow-hidden rounded-panel border border-border bg-card">
          {projects.map((p) => (
            <li key={p.id} className="border-b border-border last:border-b-0">
              <Link
                to={`/manage/projects/${p.id}`}
                className="flex items-center gap-2.5 px-3 py-2 text-13 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <LuFolderGit2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate">{(ar ? p.title_ar || p.title_en : p.title_en || p.title_ar) || p.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-5 text-muted-foreground">{t("experiences.editor.linkedProjectsHint")}</p>
    </section>
  );
}

function EditorSkeleton() {
  return (
    <Page aria-busy>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-72 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex flex-col gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-panel border border-border bg-card p-5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-6 h-9 w-full" />
              <Skeleton className="mt-4 h-9 w-2/3" />
            </div>
          ))}
        </div>
        <Skeleton className="hidden h-80 rounded-panel xl:block" />
      </div>
    </Page>
  );
}
