import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuCircleAlert, LuRotateCcw } from "react-icons/lu";
import { Button } from "@/manage/ui/button";
import { Page } from "@/manage/components/Page";
import { EmptyState } from "@/manage/components/EmptyState";

/** In-shell 404 for unknown /manage/* paths. */
export default function NotFoundPage() {
  const { t } = useTranslation("cms");
  return (
    <Page>
      <EmptyState
        className="mt-10"
        titleAs="h1"
        label={t("common.notFound.label")}
        title={t("common.notFound.title")}
        description={t("common.notFound.description")}
        action={
          <Button variant="outline" asChild>
            <Link to="/manage">
              <LuArrowLeft className="rtl:-scale-x-100" />
              {t("common.notFound.back")}
            </Link>
          </Button>
        }
      />
    </Page>
  );
}

/** errorElement for CMS screens: keeps the shell, shows what broke. */
export function RouteErrorPage() {
  const { t } = useTranslation("cms");
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error);
  return (
    <Page>
      <EmptyState
        className="mt-10"
        icon={LuCircleAlert}
        titleAs="h1"
        title={t("common.errors.generic")}
        description={<span className="font-mono text-xs">{message}</span>}
        action={
          <Button variant="outline" onClick={() => window.location.reload()}>
            <LuRotateCcw />
            {t("common.actions.retry")}
          </Button>
        }
      />
    </Page>
  );
}
