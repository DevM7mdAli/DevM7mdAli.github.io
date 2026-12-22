import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FormProvider as Form, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuCircleAlert, LuEye, LuEyeOff, LuMoon, LuSun } from "react-icons/lu";
import { getCurrentAdminUser, signInAdmin } from "@/lib/supabase";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Hint } from "@/manage/ui/tooltip";
import { Field } from "@/manage/form/Field";
import { CmsRoot } from "./CmsRoot";
import { usePreferences } from "./preferences";

const schema = z.object({
  email: z.string().trim().min(1, "common.validation.required").email("common.validation.email"),
  password: z.string().min(1, "common.validation.required"),
});
type Values = z.infer<typeof schema>;

function LoginForm() {
  const { t } = useTranslation("cms");
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const target = from && from.startsWith("/manage") && !from.startsWith("/manage/login") ? from : "/manage";
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { theme, toggleTheme, toggleLang } = usePreferences();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => {
    document.title = `${t("common.login.title")} · ${t("common.brand.name")}`;
  }, [t]);

  // Already signed in: skip the form.
  useEffect(() => {
    let alive = true;
    getCurrentAdminUser().then((user) => {
      if (alive && user) navigate(target, { replace: true });
    });
    return () => {
      alive = false;
    };
  }, [navigate, target]);

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setServerError(null);
    try {
      await signInAdmin(email, password);
      navigate(target, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setServerError(/invalid login credentials/i.test(message) ? t("common.login.invalidCredentials") : message);
    }
  });

  const themeLabel = theme === "dark" ? t("common.shell.themeToLight") : t("common.shell.themeToDark");
  const pending = form.formState.isSubmitting;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 opacity-70" />

      <header className="relative flex items-center justify-between gap-3 p-4 sm:p-6">
        <Button variant="ghost" size="sm" asChild className="-ms-2">
          <Link to="/">
            <LuArrowLeft className="rtl:-scale-x-100" />
            {t("common.login.back")}
          </Link>
        </Button>
        <div className="flex items-center gap-0.5">
          <Hint label={themeLabel}>
            <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label={themeLabel}>
              {theme === "dark" ? <LuSun /> : <LuMoon />}
            </Button>
          </Hint>
          <Hint label={t("common.shell.languageSwitch")}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleLang}
              aria-label={t("common.shell.languageSwitch")}
              className="font-mono text-xs font-semibold"
            >
              <span lang={t("common.shell.languageCode") === "EN" ? "en" : "ar"}>{t("common.shell.languageCode")}</span>
            </Button>
          </Hint>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 pb-20 pt-4">
        <div className="w-full max-w-[23rem]">
          <div className="mb-8 flex flex-col items-center gap-5 text-center">
            <img src="/DMA.png" alt="" width={48} height={48} className="logo-themable size-12 object-contain" />
            <div className="flex w-full items-center gap-3">
              <span aria-hidden className="h-px flex-1 bg-border" />
              <span className="cms-label">{t("common.login.eyebrow")}</span>
              <span aria-hidden className="h-px flex-1 bg-border" />
            </div>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[calc(-0.025em*var(--tracking-scale))]">
                {t("common.login.title")}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">{t("common.login.subtitle")}</p>
            </div>
          </div>

          <Form {...form}>
            <form
              onSubmit={onSubmit}
              noValidate
              className="flex flex-col gap-4 rounded-panel border border-border bg-card p-5 shadow-panel sm:p-6"
            >
              {serverError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-control border border-destructive/30 bg-destructive/[0.07] px-3 py-2.5 text-13"
                >
                  <LuCircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium text-destructive">{t("common.login.failed")}</span>
                    <span className="text-muted-foreground">{serverError}</span>
                  </div>
                </div>
              )}

              <Field name="email" label={t("common.login.email")} required>
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoFocus
                  dir="ltr"
                  placeholder={t("common.login.emailPlaceholder")}
                  className="h-10"
                  {...form.register("email")}
                />
              </Field>

              <Field name="password" label={t("common.login.password")} required>
                {(control) => (
                  // Passwords are LTR content: keep the reveal toggle on the
                  // side the input pads for, in both directions.
                  <div className="relative" dir="ltr">
                    <Input
                      {...control}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      dir="ltr"
                      className="h-10 pe-10"
                      {...form.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-pressed={showPassword}
                      aria-controls={control.id}
                      aria-label={showPassword ? t("common.login.hidePassword") : t("common.login.showPassword")}
                      className="absolute end-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-chip text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? <LuEyeOff className="size-4" aria-hidden /> : <LuEye className="size-4" aria-hidden />}
                    </button>
                  </div>
                )}
              </Field>

              <Button type="submit" size="lg" pending={pending} className="mt-1 w-full">
                {pending ? t("common.login.submitting") : t("common.login.submit")}
              </Button>
            </form>
          </Form>

          <p className="mt-6 text-center text-xs text-muted-foreground">{t("common.login.footnote")}</p>
        </div>
      </main>
    </div>
  );
}

/** Element of the `/manage/login` route. */
export default function LoginPage() {
  return (
    <CmsRoot>
      <LoginForm />
    </CmsRoot>
  );
}
