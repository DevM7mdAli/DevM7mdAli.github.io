import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { IconType } from "react-icons";
import { LuGithub, LuLinkedin, LuMail, LuTriangleAlert, LuTwitter } from "react-icons/lu";
import { fetchProfileSettingsOrThrow, updateProfileSettings, type ProfileSettings } from "@/lib/supabase";
import { cmsKeys } from "@/manage/lib/queryKeys";
import { storageUploader } from "@/manage/lib/upload";
import { EmptyState, Page, PageHeader, toast } from "@/manage/components";
import { BilingualField, Field, Form, SaveBar, useForm, useFormContext, useUnsavedChangesGuard, useWatch, zodResolver } from "@/manage/form";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Skeleton } from "@/manage/ui/skeleton";
import { HeroPreview } from "./HeroPreview";
import { ResumeField } from "./ResumeField";
import {
  ABOUT_MAX,
  CURRENT_DOMAIN,
  LINK_HOSTS,
  OLD_DOMAIN,
  PROFILE_DEFAULTS,
  hostMatches,
  parseMailto,
  pointsAtOldDomain,
  profileSchema,
  toPayload,
  toValues,
  type LinkKey,
  type ProfileValues,
} from "./model";
import { Notice, OpenLinkButton, Section } from "./parts";

const uploadResume = storageUploader("resumes");

export default function ProfilePage() {
  const { t } = useTranslation("cms");
  // The strict fetcher throws on a failed read (shown as an error state with
  // retry), so null here really means "no profile row yet".
  const query = useQuery({ queryKey: cmsKeys.profile, queryFn: fetchProfileSettingsOrThrow, staleTime: 60_000 });

  return (
    <Page>
      <PageHeader
        label={t("common.nav.groupSite")}
        title={t("common.nav.profile")}
        description={t("profile.header.description")}
        meta={<LastSaved row={query.data} />}
      />
      {query.isPending ? (
        <ProfileSkeleton />
      ) : query.isError ? (
        <EmptyState
          icon={LuTriangleAlert}
          title={t("profile.errors.load")}
          description={query.error.message}
          action={
            <Button variant="outline" onClick={() => query.refetch()}>
              {t("common.actions.retry")}
            </Button>
          }
        />
      ) : (
        <ProfileForm row={query.data} />
      )}
    </Page>
  );
}

function LastSaved({ row }: { row: ProfileSettings | null | undefined }) {
  const { t, i18n } = useTranslation("cms");
  const at = (row as (ProfileSettings & { updated_at?: string }) | null | undefined)?.updated_at;
  if (!at) return null;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString(i18n.language === "ar" ? "ar" : "en-US", { year: "numeric", month: "short", day: "numeric", calendar: "gregory" });
  return <>{t("profile.header.lastSaved", { date })}</>;
}

function ProfileForm({ row }: { row: ProfileSettings | null }) {
  const { t } = useTranslation("cms");
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: toValues(row), mode: "onTouched" });
  const { isDirty } = form.formState;
  const guard = useUnsavedChangesGuard(isDirty);

  // A background refetch (another tab saved) refreshes a clean form.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(toValues(row));
  }, [row]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep links from the overview (/manage/profile#resume) land on the section.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    el?.scrollIntoView({ block: "start" });
  }, [hash]);

  const mutation = useMutation({ mutationFn: (payload: ProfileSettings) => updateProfileSettings(payload) });

  const save = form.handleSubmit(
    async (values) => {
      const payload = toPayload(values);
      try {
        await mutation.mutateAsync(payload);
      } catch (err) {
        toast.error(t("profile.toast.failed"), { description: err instanceof Error ? err.message : String(err) });
        return;
      }
      // Normalised (trimmed, mailto: re-parsed) so the form is clean.
      form.reset(toValues(payload));
      toast.success(t("profile.toast.saved"), { description: t("profile.toast.savedDescription") });
      void queryClient.invalidateQueries({ queryKey: cmsKeys.profile });
      // The public site's useProfile() reads its own key.
      void queryClient.invalidateQueries({ queryKey: ["profileSettings"] });
    },
    () => toast.error(t("common.form.errorSummary")),
  );

  return (
    <Form {...form}>
      <form onSubmit={save} noValidate className="flex flex-col gap-6">
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
          <div className="flex min-w-0 flex-col gap-8">
            <Section id="about" title={t("profile.sections.about")} hint={t("profile.sections.aboutHint")}>
              <BilingualField
                label={t("profile.about.label")}
                names={{ en: "about_en", ar: "about_ar" }}
                multiline
                rows={6}
                maxLength={ABOUT_MAX}
                placeholder={{ en: t("profile.about.placeholderEn"), ar: t("profile.about.placeholderAr") }}
                description={t("profile.about.description")}
              />
            </Section>

            <Section id="contact" title={t("profile.sections.contact")} hint={t("profile.sections.contactHint")}>
              <EmailField />
              <LinkField name="linkedin_url" icon={LuLinkedin} label={t("profile.fields.linkedin")} />
              <LinkField name="github_url" icon={LuGithub} label={t("profile.fields.github")} />
              <LinkField name="x_url" icon={LuTwitter} label={t("profile.fields.x")} />
            </Section>

            <Section id="resume" title={t("profile.sections.resume")} hint={t("profile.sections.resumeHint")}>
              <ResumeField name="resume_url" upload={uploadResume} onBusyChange={setUploading} />
            </Section>
          </div>

          <aside aria-labelledby="preview-title" className="flex flex-col gap-3 xl:sticky xl:top-20">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <h2 id="preview-title" className="cms-label">
                  {t("profile.sections.preview")}
                </h2>
                <span aria-hidden className="h-px flex-1 bg-border" />
              </div>
              <p className="text-13 text-muted-foreground">{t("profile.sections.previewHint")}</p>
            </div>
            <HeroPreview />
          </aside>
        </div>

        <SaveBar dirty={isDirty} pending={mutation.isPending} disabled={uploading} onSave={save} onDiscard={() => form.reset()} />
        {guard.dialog}
      </form>
    </Form>
  );
}

/** Label with a small leading icon. */
function IconLabel({ icon: Icon, children }: { icon: IconType; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="size-3.5 text-muted-foreground" aria-hidden />
      {children}
    </span>
  );
}

/** "Leave empty to use the built-in default: <value>". */
function DefaultHint({ value, current }: { value: string; current: string }) {
  const { t } = useTranslation("cms");
  // Nothing to say when the field already holds the built-in value.
  if (current.trim() === value) return null;
  return (
    <>
      {t("profile.fields.emptyUsesDefault")}{" "}
      <bdi dir="ltr" className="break-all text-foreground/80">
        {value}
      </bdi>
    </>
  );
}

function EmailField() {
  const { t } = useTranslation("cms");
  const { register, control } = useFormContext<ProfileValues>();
  const [value, query] = useWatch({ control, name: ["email", "email_query"] });
  const address = parseMailto(value).address.trim();
  const href = address ? `mailto:${address}${parseMailto(value).query || query}` : null;
  const defaultAddress = parseMailto(PROFILE_DEFAULTS.email).address;

  return (
    <Field
      name="email"
      label={<IconLabel icon={LuMail}>{t("profile.fields.email")}</IconLabel>}
      description={
        <span className="flex flex-col gap-0.5">
          <span>
            {t("profile.fields.emailDescription")}
            {query && ` ${t("profile.fields.emailQueryKept", { query: `\u2066${query}\u2069` })}`}
          </span>
          {address !== defaultAddress && (
            <span>
              <DefaultHint value={defaultAddress} current={address} />
            </span>
          )}
        </span>
      }
    >
      {(c) => (
        <div className="flex gap-2">
          <Input {...c} type="email" inputMode="email" autoComplete="email" dir="ltr" placeholder={defaultAddress} {...register("email")} />
          <OpenLinkButton href={href} label={t("profile.fields.openNamed", { name: t("profile.fields.email") })} />
        </div>
      )}
    </Field>
  );
}

function LinkField({ name, label, icon }: { name: LinkKey; label: string; icon: IconType }) {
  const { t } = useTranslation("cms");
  const { register, control } = useFormContext<ProfileValues>();
  const value = (useWatch({ control, name }) ?? "").trim();
  const valid = /^https?:\/\/\S+\.\S+/.test(value);
  const old = pointsAtOldDomain(value);
  const mismatch = valid && !old && !hostMatches(name, value);

  return (
    <div className="flex flex-col gap-2">
      <Field name={name} label={<IconLabel icon={icon}>{label}</IconLabel>} description={value === PROFILE_DEFAULTS[name] ? undefined : <DefaultHint value={PROFILE_DEFAULTS[name]} current={value} />}>
        {(c) => (
          <div className="flex gap-2">
            <Input {...c} type="url" inputMode="url" dir="ltr" placeholder={PROFILE_DEFAULTS[name]} {...register(name)} />
            <OpenLinkButton href={valid ? value : null} label={t("profile.fields.openNamed", { name: label })} />
          </div>
        )}
      </Field>
      {old && <Notice icon={LuTriangleAlert}>{t("profile.fields.oldDomain", { old: OLD_DOMAIN, current: CURRENT_DOMAIN })}</Notice>}
      {mismatch && <Notice>{t("profile.fields.hostMismatch", { site: LINK_HOSTS[name].site })}</Notice>}
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]" aria-busy>
      <div className="flex flex-col gap-8">
        {[180, 260, 160].map((h, i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="w-full rounded-panel" style={{ height: h }} />
          </div>
        ))}
      </div>
      <div className="hidden flex-col gap-3 xl:flex">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-80 w-full rounded-panel" />
      </div>
    </div>
  );
}
