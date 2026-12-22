import { useTranslation } from "react-i18next";
import PageShell, { PageSpinner } from "../PageShell";
import DetailTop from "./DetailTop";
import "./detail.css";

type Props = {
  to: string;
  label: string;
  /** The request failed, which is not the same as the page not existing. */
  failed: boolean;
  onRetry: () => void;
};

/** A detail page with nothing to show yet. Full height, so the footer isn't
    on screen only to be pushed away when the content lands. */
export default function DetailPending({ to, label, failed, onRetry }: Props) {
  const { t } = useTranslation();
  return (
    <PageShell wide>
      <div className="dt-wrap dt-pending">
        <DetailTop to={to} label={label} />
        {failed ? (
          <div className="dt-failed" role="alert">
            <h1 className="dt-heading">{t("detail.loadFailed")}</h1>
            <p className="dt-body">{t("detail.loadFailedHint")}</p>
            <button type="button" className="btn-signal dt-retry" onClick={onRetry}>
              {t("detail.retry")}
            </button>
          </div>
        ) : (
          <PageSpinner />
        )}
      </div>
    </PageShell>
  );
}
