import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { motion, type Variants } from "motion/react";
import {
  fetchExperienceBySlug,
  fetchExperiences,
  fetchProjects,
  type Experience,
  type Locale,
  type Project,
} from "../lib/supabase";
import { formatMonthYear } from "../utils/date";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { REVEAL_SPRING, STAGGER } from "../motion/tokens";
import PageShell from "../components/PageShell";
import CompanyLogo from "../components/Experience/CompanyLogo";
import Error404 from "../components/Error";
import DetailPending from "../components/detail/DetailPending";
import DetailTop from "../components/detail/DetailTop";
import CareerTimeline from "../components/detail/CareerTimeline";
import BuiltHere from "../components/detail/BuiltHere";
import NextStrip from "../components/detail/NextStrip";
import Tool from "../components/detail/Tool";
import { projectColor, projectScreen, roleLength, shortCompany, toolCounts } from "../components/detail/model";
import "../components/detail/experience.css";

const STALE = 1000 * 60 * 5;

const builtDuring = (projects: Project[], exp: Experience) =>
  projects.filter((p) => (p.experience_id ?? p.associated_work?.id) === exp.id);

// The page's one entrance: who, what and when arrive in reading order.
const HEADER: Variants = { show: { transition: { staggerChildren: STAGGER } } };
const RISE: Variants = {
  hide: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: REVEAL_SPRING },
};

function RoleHeader({ exp, locale }: { exp: Experience; locale: Locale }) {
  const { t } = useTranslation();
  const { years, months } = roleLength(exp);
  const length = [years && t("detail.years", { count: years }), months && t("detail.months", { count: months })]
    .filter(Boolean)
    .join(t("detail.durationJoin"));

  return (
    <motion.div variants={HEADER} initial="hide" animate="show">
      <motion.div className="dt-company" variants={RISE}>
        <span aria-hidden>
          {/* Short name: initials of "Shaguf | شغوف" would read "S|". */}
          <CompanyLogo name={shortCompany(exp.company_name, locale)} logo_url={exp.company_logo_url} size={56} />
        </span>
        <div>
          <p className="dt-company-name">
            <bdi>{exp.company_name}</bdi>
          </p>
          {exp.is_current && <p className="dt-company-now">{t("detail.workingNow")}</p>}
        </div>
      </motion.div>

      <motion.header className="dt-hero dt-hero-role" variants={RISE}>
        <h1 className="dt-title" data-size={exp.role.length > 18 ? "md" : "lg"}>
          {exp.role}
        </h1>
        {exp.description && (
          <p className="dt-lead" data-long>
            {exp.description}
          </p>
        )}
      </motion.header>

      <motion.dl className="dt-facts dt-role-facts" variants={RISE}>
        <div>
          <dt>{t("detail.dates")}</dt>
          <dd>
            {formatMonthYear(exp.start_date, locale)} –{" "}
            {exp.end_date ? formatMonthYear(exp.end_date, locale) : t("experience.present")}
          </dd>
        </div>
        <div>
          <dt>{t("detail.length")}</dt>
          <dd>{length}</dd>
        </div>
        {exp.location && (
          <div>
            <dt>{t("detail.location")}</dt>
            <dd>{exp.location}</dd>
          </div>
        )}
      </motion.dl>
    </motion.div>
  );
}

export default function ExperienceDetail() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "ar" ? "ar" : "en") as Locale;

  const { data: roles = [], isPending: rolesPending, refetch: refetchRoles } = useQuery({
    queryKey: ["experiences", locale],
    queryFn: () => fetchExperiences(locale),
    staleTime: STALE,
    // A language switch keeps the page, and the reader's place on it.
    placeholderData: keepPreviousData,
  });
  const { data: allProjects = [], isPending: projectsPending } = useQuery({
    queryKey: ["projects", locale],
    queryFn: () => fetchProjects(locale),
    staleTime: STALE,
    placeholderData: keepPreviousData,
  });

  const listed = roles.find((e) => e.slug === slug);
  const { data: own, isPending, isError, refetch } = useQuery({
    queryKey: ["experience", slug, locale],
    queryFn: () => fetchExperienceBySlug(slug, locale),
    enabled: !!slug,
    retry: 1,
    placeholderData: (prev) => listed ?? (prev?.slug === slug ? prev : undefined),
  });
  const exp = isError ? listed : own;

  useDocumentMeta({
    title: exp ? `${exp.role} · ${shortCompany(exp.company_name, locale)}` : undefined,
    description: exp?.description ?? undefined,
    canonicalPath: exp ? `/experience/${exp.slug}` : undefined,
    image: exp?.company_logo_url,
  });

  if (!exp) {
    // An unknown slug is a genuine 404, not an empty page.
    if (!isPending && !isError) return <Error404 />;
    return (
      <DetailPending
        to="/experience"
        label={t("experience.backToList")}
        failed={isError}
        onRetry={() => {
          refetch();
          refetchRoles();
        }}
      />
    );
  }

  const built = builtDuring(allProjects, exp);
  const tools = toolCounts(built);

  // Newest first, so the next one down is the role before this.
  const at = roles.findIndex((e) => e.id === exp.id);
  const older = at < 0 ? undefined : roles[at + 1];
  const next = older ?? (at > 0 ? roles[at - 1] : undefined);
  const nextProject = next && builtDuring(allProjects, next)[0];

  return (
    <PageShell wide>
      {/* Keyed by role: going from one to another replays the entrance and
          drops the last role's active row and image state. */}
      <article key={exp.id}>
        <div className="dt-wrap">
          <DetailTop to="/experience" label={t("experience.backToList")} />
          <RoleHeader exp={exp} locale={locale} />

          {rolesPending ? (
            <div className="dt-career dt-career-hold" aria-hidden />
          ) : (
            <CareerTimeline roles={roles} current={exp.slug} locale={locale} />
          )}

          {projectsPending ? <div className="dt-built-hold" aria-hidden /> : <BuiltHere projects={built} />}

          {tools.length > 0 && (
            <section className="dt-section" aria-labelledby="role-kit">
              <h2 id="role-kit" className="dt-heading">
                {t("detail.kit")}
              </h2>
              <ul className="dt-tools dt-kit">
                {tools.map(({ skill, count }) => (
                  <li key={skill.id}>
                    <Tool
                      skill={skill}
                      count={
                        built.length > 1 ? { value: count, label: t("detail.toolUses", { count }) } : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {next && (
          <NextStrip
            to={`/experience/${next.slug}`}
            label={t(older ? "detail.before" : "detail.after")}
            title={shortCompany(next.company_name, locale)}
            image={nextProject && projectScreen(nextProject)}
            color={projectColor(nextProject)}
          />
        )}
      </article>
    </PageShell>
  );
}
