import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuCircleAlert, LuEllipsis, LuExternalLink, LuFileQuestion, LuLink, LuTrash2 } from "react-icons/lu";
import type { Experience, Project, ProjectCategory, Skill, SkillGroup } from "@/lib/supabase";
import { SHOWCASE_PRESET_COLORS } from "@/components/projects/FeaturedProjectStack";
import { EmptyState, Page, PageHeader, toast, toastDelete, useConfirm, usePendingDeletes } from "@/manage/components";
import {
  BilingualField,
  Controller,
  Field,
  Form,
  ImageFormField,
  SaveBar,
  SlugField,
  useForm,
  useUnsavedChangesGuard,
  useWatch,
  zodResolver,
  type FieldControlProps,
} from "@/manage/form";
import { storageUploader } from "@/manage/lib/upload";
import { usePageCrumb } from "@/manage/shell/ShellContext";
import { Button } from "@/manage/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/manage/ui/dropdown-menu";
import { Input } from "@/manage/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/manage/ui/select";
import { Skeleton } from "@/manage/ui/skeleton";
import { Switch } from "@/manage/ui/switch";
import {
  deleteProjects,
  invalidateProjects,
  useCategoriesQuery,
  useExperiencesQuery,
  useProjectsQuery,
  useSaveProject,
  useSkillGroupsQuery,
  useSkillsQuery,
} from "./api";
import {
  DESCRIPTION_MAX,
  EMPTY_VALUES,
  TITLE_MAX,
  categoryName,
  experienceLabel,
  formatDate,
  projectSchema,
  projectTitle,
  publicPath,
  sortSkillIds,
  toPayload,
  toValues,
  type ProjectValues,
} from "./model";
import { NewCategoryPopover } from "./NewCategoryPopover";
import { ProjectPreview } from "./ProjectPreview";
import { ShowcaseColorField } from "./ShowcaseColorField";
import { SkillsCombobox } from "./SkillsCombobox";

const NONE = "none";
const NO_SKILLS: Skill[] = [];
const NO_GROUPS: SkillGroup[] = [];
const NO_CATEGORIES: ProjectCategory[] = [];
const NO_EXPERIENCES: Experience[] = [];

/** /manage/projects/new and /manage/projects/:id */
export default function ProjectEditorPage() {
  const { id } = useParams<{ id?: string }>();
  const projects = useProjectsQuery();
  const skills = useSkillsQuery();
  const groups = useSkillGroupsQuery();
  const categories = useCategoriesQuery();
  const experiences = useExperiencesQuery();
  const pendingDeletes = usePendingDeletes("projects");

  const record = id ? projects.data?.find((p) => p.id === id) : undefined;
  const loading = projects.isLoading || (Boolean(id) && skills.isLoading);

  if (loading) return <EditorSkeleton />;
  if (projects.isError) return <LoadError message={projects.error.message} onRetry={() => void projects.refetch()} />;
  if (id && (!record || pendingDeletes.has(id))) return <NotFound />;

  return (
    <ProjectForm
      // A fresh form per record: defaults are read once, and SlugField
      // decides "linked or not" from them on mount.
      key={id ?? "new"}
      record={record}
      all={projects.data ?? []}
      skills={skills.data ?? NO_SKILLS}
      skillsLoading={skills.isLoading || groups.isLoading}
      groups={groups.data ?? NO_GROUPS}
      categories={categories.data ?? NO_CATEGORIES}
      experiences={experiences.data ?? NO_EXPERIENCES}
    />
  );
}

/* ── Form ───────────────────────────────────────────────── */

type FormProps = {
  record: Project | undefined;
  all: Project[];
  skills: Skill[];
  skillsLoading: boolean;
  groups: SkillGroup[];
  categories: ProjectCategory[];
  experiences: Experience[];
};

function ProjectForm({ record, all, skills, skillsLoading, groups, categories, experiences }: FormProps) {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const save = useSaveProject();
  const isNew = !record;
  const [coverBusy, setCoverBusy] = useState(false);
  const [showcaseBusy, setShowcaseBusy] = useState(false);

  const takenSlugs = useMemo(() => new Set(all.filter((p) => p.id !== record?.id).map((p) => p.slug)), [all, record?.id]);
  const schema = useMemo(() => projectSchema(takenSlugs), [takenSlugs]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const defaultValues = useMemo(() => (record ? toValues(record, skills) : EMPTY_VALUES), []);
  const form = useForm<ProjectValues>({ resolver: zodResolver(schema), defaultValues, shouldFocusError: false });
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard(form.formState.isDirty);

  const savedTitle = record ? projectTitle(record, lang) : "";
  usePageCrumb(isNew ? null : savedTitle);

  const onSubmit = form.handleSubmit(
    async (values) => {
      try {
        const payload = toPayload(values);
        // Replacing skills is a delete + insert; only do it when they changed.
        const saved = new Set(form.formState.defaultValues?.skill_ids ?? []);
        if (record && saved.size === new Set(values.skill_ids).size && values.skill_ids.every((s) => saved.has(s))) {
          delete payload.skill_ids;
        }
        const { id } = await save.mutateAsync({ id: record?.id, payload });
        form.reset(values);
        toast.success(t(isNew ? "projects.editor.created" : "projects.editor.saved"));
        if (isNew) {
          guard.skipNext();
          navigate(id ? `/manage/projects/${id}` : "/manage/projects", { replace: true });
        }
      } catch (err) {
        toast.error(t("projects.editor.saveFailed"), { description: err instanceof Error ? err.message : undefined });
      }
    },
    () => {
      // First invalid control in reading order (RHF's own pick follows
      // registration order, which isn't the page order here).
      requestAnimationFrame(() => {
        const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        el?.scrollIntoView({ block: "center" });
        el?.focus({ preventScroll: true });
      });
      toast.error(t("common.form.errorSummary"));
    },
  );

  const remove = async () => {
    if (!record) return;
    const name = projectTitle(record, lang);
    const ok = await confirm({
      title: t("projects.editor.deleteConfirmTitle", { name }),
      description: t("common.confirm.deleteDescription"),
      destructive: true,
    });
    if (!ok) return;
    toastDelete({
      scope: "projects",
      ids: [record.id],
      message: t("common.delete.deleted", { name }),
      errorMessage: t("common.delete.failed", { name }),
      commit: () => deleteProjects([record.id]),
      onCommitted: () => invalidateProjects(qc),
    });
    guard.skipNext();
    navigate("/manage/projects");
  };

  const copyLink = async () => {
    if (!record) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${publicPath(record.slug)}`);
      toast.success(t("projects.list.linkCopied"), { description: publicPath(record.slug) });
    } catch {
      toast.error(t("projects.list.copyFailed"));
    }
  };

  // Position the record takes on the site (for the preview's index and the
  // walk's "01 / 04"); a new project is shown last.
  const position = record ? all.findIndex((p) => p.id === record.id) : all.length;
  const walk = useMemo(() => walkSlot(all, record, position), [all, record, position]);

  return (
    <Page className="xl:max-w-[78rem]">
      <PageHeader
        label={t("common.nav.projects")}
        title={isNew ? t("projects.editor.newTitle") : savedTitle || t("projects.editor.untitled")}
        description={isNew ? t("projects.editor.newDescription") : t("projects.editor.editDescription")}
        meta={record?.created_at ? t("projects.editor.added", { date: formatDate(record.created_at, lang) }) : undefined}
        actions={
          record && (
            <>
              <Button asChild variant="outline">
                <a href={publicPath(record.slug)} target="_blank" rel="noopener noreferrer">
                  <LuExternalLink />
                  {t("projects.list.actions.view")}
                  <span className="sr-only"> {t("common.shell.opensInNewTab")}</span>
                </a>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label={t("projects.editor.moreActions")}>
                    <LuEllipsis />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void copyLink()}>
                    <LuLink />
                    {t("projects.list.actions.copyLink")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => void remove()}>
                    <LuTrash2 />
                    {t("projects.list.actions.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )
        }
      />

      <Form {...form}>
        <form ref={formRef} onSubmit={onSubmit} noValidate className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_23rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="flex min-w-0 flex-col gap-10">
            <Section title={t("projects.editor.sections.basics")} hint={t("projects.editor.sections.basicsHint")}>
              <BilingualField
                label={t("projects.editor.fields.title")}
                names={{ en: "title_en", ar: "title_ar" }}
                required={{ en: true }}
                maxLength={TITLE_MAX}
                placeholder={{ en: t("projects.editor.fields.titlePlaceholderEn"), ar: t("projects.editor.fields.titlePlaceholderAr") }}
                description={t("projects.editor.fields.titleHint")}
              />
              <BilingualField
                label={t("projects.editor.fields.description")}
                names={{ en: "description_en", ar: "description_ar" }}
                multiline
                rows={4}
                maxLength={DESCRIPTION_MAX}
                placeholder={{ en: t("projects.editor.fields.descriptionPlaceholderEn"), ar: t("projects.editor.fields.descriptionPlaceholderAr") }}
                description={t("projects.editor.fields.descriptionHint")}
              />
              <SlugField name="slug" source="title_en" label={t("projects.editor.fields.slug")} prefix="/projects/" required />
            </Section>

            <Section title={t("projects.editor.sections.media")} hint={t("projects.editor.sections.mediaHint")}>
              <ImageFormField
                name="image_url"
                label={t("projects.editor.fields.cover")}
                description={t("projects.editor.fields.coverHint")}
                upload={storageUploader("projects")}
                onBusyChange={setCoverBusy}
                altRequired={false}
                aspect="video"
                fit="cover"
                className="max-w-xl"
              />
            </Section>

            <Section title={t("projects.editor.sections.links")} hint={t("projects.editor.sections.linksHint")}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field name="live_url" label={t("projects.editor.fields.liveUrl")} optional>
                  <Input dir="ltr" type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://" {...form.register("live_url")} />
                </Field>
                <Field name="github_url" label={t("projects.editor.fields.githubUrl")} optional>
                  <Input dir="ltr" type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://github.com/…" {...form.register("github_url")} />
                </Field>
              </div>
            </Section>

            <Section title={t("projects.editor.sections.classification")} hint={t("projects.editor.sections.classificationHint")}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  name="category_id"
                  label={t("projects.editor.fields.category")}
                  labelAside={<NewCategoryPopover onCreated={(id) => form.setValue("category_id", id, { shouldDirty: true })} />}
                >
                  {(control) => (
                    <Controller
                      control={form.control}
                      name="category_id"
                      render={({ field }) => (
                        <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
                          <SelectTrigger {...control} ref={field.ref} onBlur={field.onBlur}>
                            <SelectValue placeholder={t("projects.editor.fields.chooseCategory")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>{t("projects.editor.fields.noCategory")}</SelectItem>
                            {categories.length > 0 && <SelectSeparator />}
                            {categories.map((c) => (
                              <SelectItem key={c.id} value={String(c.id)}>
                                {categoryName(c, lang)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  )}
                </Field>
                <Field name="experience_id" label={t("projects.editor.fields.experience")} description={t("projects.editor.fields.experienceHint")}>
                  {(control) => (
                    <Controller
                      control={form.control}
                      name="experience_id"
                      render={({ field }) => (
                        <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
                          <SelectTrigger {...control} ref={field.ref} onBlur={field.onBlur}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>{t("projects.editor.fields.personalProject")}</SelectItem>
                            {experiences.length > 0 && <SelectSeparator />}
                            {experiences.map((e) => (
                              <SelectItem key={e.id} value={e.id}>
                                {experienceLabel(e, lang)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  )}
                </Field>
              </div>
              <Field name="skill_ids" label={t("projects.editor.fields.skills")} description={t("projects.editor.fields.skillsHint")}>
                {(control: FieldControlProps) => (
                  <Controller
                    control={form.control}
                    name="skill_ids"
                    render={({ field }) => (
                      <SkillsCombobox
                        control={control}
                        value={field.value}
                        onChange={field.onChange}
                        skills={skills}
                        groups={groups}
                        isLoading={skillsLoading}
                        normalize={(ids) => sortSkillIds(ids, skills)}
                      />
                    )}
                  />
                )}
              </Field>
            </Section>

            <Section title={t("projects.editor.sections.visibility")} hint={t("projects.editor.sections.visibilityHint")}>
              <FeaturedFields onShowcaseBusy={setShowcaseBusy} autoColor={SHOWCASE_PRESET_COLORS[walk.index % SHOWCASE_PRESET_COLORS.length]} />
            </Section>

            <SaveBar
              dirty={form.formState.isDirty}
              pending={save.isPending || form.formState.isSubmitting}
              disabled={coverBusy || showcaseBusy}
              alwaysVisible={isNew}
              saveLabel={isNew ? t("projects.editor.create") : undefined}
              message={isNew && !form.formState.isDirty ? t("projects.editor.notSaved") : undefined}
              onSave={() => void onSubmit()}
              onDiscard={() => form.reset()}
            />
          </div>

          <aside className="hidden xl:block xl:sticky xl:top-[4.5rem]">
            <PreviewPane position={position} walk={walk} skills={skills} categories={categories} experiences={experiences} />
          </aside>
          {guard.dialog}
        </form>
      </Form>
    </Page>
  );
}

/** The slot the project takes in the walk if featured: featured projects
 *  keep the site order, so it's the number of featured ones before it. */
function walkSlot(all: Project[], record: Project | undefined, position: number) {
  const others = all.filter((p) => p.is_featured && p.id !== record?.id);
  const index = record ? all.slice(0, position).filter((p) => p.is_featured && p.id !== record.id).length : others.length;
  return { index, total: others.length + 1 };
}

function PreviewPane({
  position,
  walk,
  skills,
  categories,
  experiences,
}: {
  position: number;
  walk: { index: number; total: number };
  skills: Skill[];
  categories: ProjectCategory[];
  experiences: Experience[];
}) {
  const watched = useWatch<ProjectValues>();
  const values = { ...EMPTY_VALUES, ...watched } as ProjectValues;
  return (
    <ProjectPreview
      values={values}
      skills={skills}
      categories={categories}
      experiences={experiences}
      walkIndex={walk.index}
      walkTotal={walk.total}
      cardIndex={position}
    />
  );
}

function FeaturedFields({ onShowcaseBusy, autoColor }: { onShowcaseBusy: (busy: boolean) => void; autoColor: string }) {
  const { t } = useTranslation("cms");
  const featured = useWatch<ProjectValues, "is_featured">({ name: "is_featured" });
  const switchId = `featured${useId().replace(/:/g, "")}`;
  return (
    <>
      <Controller<ProjectValues, "is_featured">
        name="is_featured"
        render={({ field }) => (
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <label htmlFor={switchId} className="text-13 font-medium leading-5 text-foreground">
                {t("projects.editor.fields.featured")}
              </label>
              <p id={`${switchId}-desc`} className="text-xs leading-5 text-muted-foreground">
                {t("projects.editor.fields.featuredHint")}
              </p>
            </div>
            <Switch
              id={switchId}
              ref={field.ref}
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
              aria-describedby={`${switchId}-desc`}
              className="mt-0.5"
            />
          </div>
        )}
      />
      {featured && (
        <div className="flex flex-col gap-6 border-t border-border pt-5">
          <ImageFormField
            name="showcase_image_url"
            label={t("projects.editor.fields.showcaseImage")}
            description={t("projects.editor.fields.showcaseImageHint")}
            upload={storageUploader("projects/showcase")}
            onBusyChange={onShowcaseBusy}
            altRequired={false}
            aspect="video"
            fit="contain"
            className="max-w-md"
          />
          <Field name="showcase_color" label={t("projects.editor.fields.showcaseColor")} description={t("projects.editor.fields.showcaseColorHint")}>
            {(control) => (
              <Controller<ProjectValues, "showcase_color">
                name="showcase_color"
                render={({ field }) => <ShowcaseColorField control={control} value={field.value} onChange={field.onChange} autoColor={autoColor} />}
              />
            )}
          </Field>
        </div>
      )}
    </>
  );
}

/* ── Layout pieces ──────────────────────────────────────── */

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = `sec${useId().replace(/:/g, "")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <h2 id={id} className="cms-label">
          {title}
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
      {hint && <p className="-mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}
      <div className="flex flex-col gap-6 rounded-panel border border-border bg-card p-4 shadow-panel sm:p-5">{children}</div>
    </section>
  );
}

function EditorSkeleton() {
  return (
    <Page className="xl:max-w-[78rem]" aria-busy>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-3 w-20" />
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_23rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex flex-col gap-10">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="h-3 w-24" />
              <div className="flex flex-col gap-5 rounded-panel border border-border bg-card p-5">
                <Skeleton className="h-4 w-28" />
                <div className="grid gap-3 lg:grid-cols-2">
                  <Skeleton className="h-9 w-full rounded-control" />
                  <Skeleton className="h-9 w-full rounded-control" />
                </div>
                <Skeleton className="h-24 w-full rounded-control" />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden flex-col gap-3 xl:flex">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="aspect-[4/5] w-full rounded-panel" />
        </div>
      </div>
    </Page>
  );
}

function NotFound() {
  const { t } = useTranslation("cms");
  return (
    <Page>
      <EmptyState
        icon={LuFileQuestion}
        label="404"
        titleAs="h1"
        title={t("projects.editor.notFound.title")}
        description={t("projects.editor.notFound.description")}
        action={
          <Button asChild variant="outline">
            <Link to="/manage/projects">
              <LuArrowLeft className="rtl:-scale-x-100" />
              {t("projects.editor.notFound.back")}
            </Link>
          </Button>
        }
        className="mt-10"
      />
    </Page>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation("cms");
  return (
    <Page>
      <EmptyState
        icon={LuCircleAlert}
        titleAs="h1"
        title={t("projects.list.loadFailed")}
        description={message}
        action={
          <Button variant="outline" onClick={onRetry}>
            {t("common.actions.retry")}
          </Button>
        }
        className="mt-10"
      />
    </Page>
  );
}
