import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { motion, type Variants } from "motion/react";
import { fetchProjectBySlug, fetchProjects, type Locale, type Project } from "../lib/supabase";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { useSkillRows } from "../hooks/useSkills";
import { EASE_OUT, STAGGER } from "../motion/tokens";
import PageShell from "../components/PageShell";
import Error404 from "../components/Error";
import BuildSpine from "../components/detail/BuildSpine";
import DetailPending from "../components/detail/DetailPending";
import DetailTop from "../components/detail/DetailTop";
import NextStrip from "../components/detail/NextStrip";
import NightScreen from "../components/detail/NightScreen";
import SafeImg from "../components/detail/SafeImg";
import {
  hostOf,
  projectColor,
  projectScreen,
  relatedProjects,
  splitLead,
  titleSize,
  toolLayers,
  type Related,
} from "../components/detail/model";
import "../components/detail/project.css";

export default function ProjectDetail() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "ar" ? "ar" : "en") as Locale;

  const { data: projects = [], refetch: refetchList } = useQuery<Project[]>({
    queryKey: ["projects", locale],
    queryFn: () => fetchProjects(locale),
    staleTime: 1000 * 60 * 5,
    // A language switch keeps the page, and the reader's place on it.
    placeholderData: keepPreviousData,
  });
  const listed = projects.find((p) => p.slug === slug);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["project", slug, locale],
    queryFn: () => fetchProjectBySlug(slug, locale),
    enabled: !!slug,
    retry: 1,
    placeholderData: (prev) => listed ?? (prev?.slug === slug ? prev : undefined),
  });
  const project = isError ? listed : data;

  useDocumentMeta({
    title: project?.title,
    description: project?.description,
    canonicalPath: project ? `/projects/${project.slug}` : undefined,
    image: project?.image_url || project?.showcase_image_url,
  });

  if (!project) {
    if (!isPending && !isError) return <Error404 />;
    return (
      <DetailPending
        to="/projects"
        label={t("projects.backToList")}
        failed={isError}
        onRetry={() => {
          refetch();
          refetchList();
        }}
      />
    );
  }

  return (
    <PageShell wide>
      {/* Keyed: going project to project must not carry over the turned
          screen or a half-drawn line. */}
      <ProjectView key={project.slug} project={project} projects={projects} />
    </PageShell>
  );
}

const header: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: STAGGER } },
};
const headerPart: Variants = {
  hidden: { opacity: 0, y: 18 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_OUT } },
};

const pad = (n: number) => String(n).padStart(2, "0");

function ProjectView({ project, projects }: { project: Project; projects: Project[] }) {
  const { t } = useTranslation();
  const layers = toolLayers(project.skills, useSkillRows());
  const [lead, rest] = splitLead(project.description);

  const index = projects.findIndex((p) => p.id === project.id);
  const next = projects.length > 1 ? projects[(index + 1) % projects.length] : null;
  const related = relatedProjects(project, projects, next ? [next.id] : []);
  const work = project.associated_work;

  const builtHeading = <h2 className="dt-heading">{t("detail.howBuilt")}</h2>;

  return (
    <div className="dt-project">
      <div className="dt-wrap">
        <DetailTop
          to="/projects"
          label={t("projects.backToList")}
          aside={
            index >= 0 && (
              <span className="dt-position">
                <span dir="ltr" aria-hidden>
                  {pad(index + 1)} / {pad(projects.length)}
                </span>
                <span className="sr-only">
                  {t("detail.position", { n: index + 1, total: projects.length })}
                </span>
              </span>
            )
          }
        />

        <motion.header className="dt-hero" variants={header} initial="hidden" animate="shown">
          <motion.h1 className="dt-title" data-size={titleSize(project.title)} variants={headerPart}>
            <bdi>{project.title}</bdi>
          </motion.h1>
          <motion.div variants={headerPart}>
            {lead && (
              <p className="dt-lead" data-long={lead.length > 130 || undefined}>
                {lead}
              </p>
            )}
            <Actions project={project} />
          </motion.div>
        </motion.header>
      </div>

      <NightScreen src={projectScreen(project)} title={project.title} color={projectColor(project)} />

      <div className="dt-wrap">
        {work && (
          <dl className="dt-facts">
            {project.category && (
              <div>
                <dt>{t("detail.type")}</dt>
                <dd>{project.category.name}</dd>
              </div>
            )}
            <div>
              <dt>{t("detail.builtAt")}</dt>
              <dd>
                <Link to={`/experience/${work.slug}`} className="dt-facts-link">
                  <bdi>{work.company_name}</bdi>
                </Link>
                <span className="dt-facts-role">
                  {" · "}
                  <bdi>{work.role}</bdi>
                </span>
              </dd>
            </div>
          </dl>
        )}

        {(rest || layers.length > 0) && (
          <section className="dt-section dt-story">
            <div>
              {rest ? (
                <>
                  <h2 className="dt-heading">{t("detail.about")}</h2>
                  <p className="dt-body">{rest}</p>
                </>
              ) : (
                builtHeading
              )}
            </div>
            {layers.length > 0 && (
              <div>
                {rest && builtHeading}
                <BuildSpine layers={layers} />
              </div>
            )}
          </section>
        )}

        {related.length > 0 && <SameTools related={related} />}
      </div>

      {next && (
        <NextStrip
          to={`/projects/${next.slug}`}
          label={t("detail.nextProject")}
          title={next.title}
          image={next.image_url}
          color={projectColor(next)}
        />
      )}
    </div>
  );
}

/** Where to see it: the live site, the code, or why there is neither. */
function Actions({ project: { live_url, github_url } }: { project: Project }) {
  const { t } = useTranslation();
  // Some projects list their repository as the live link too.
  const live = live_url === github_url ? null : live_url;
  const newTab = { target: "_blank", rel: "noopener noreferrer" };

  return (
    <div className="dt-actions">
      {live && (
        <a href={live} {...newTab} className="btn-signal dt-action">
          {t("detail.visit")} <bdi>{hostOf(live)}</bdi>
        </a>
      )}
      {github_url && (
        <a href={github_url} {...newTab} className={`${live ? "btn-ghost" : "btn-signal"} dt-action`}>
          {t("projects.sourceCode")}
        </a>
      )}
      {!live && !github_url && <span className="dt-private">{t("detail.privateNote")}</span>}
    </div>
  );
}

function SameTools({ related }: { related: Related[] }) {
  const { t } = useTranslation();
  return (
    <section className="dt-section">
      <h2 className="dt-heading">{t("detail.sameTools")}</h2>
      <ul className="dt-related">
        {related.map(({ project, shared }) => (
          <li key={project.id}>
            <Link to={`/projects/${project.slug}`}>
              <span className="dt-related-cover">
                <SafeImg src={project.image_url} />
              </span>
              <div>
                <h3>
                  <bdi>{project.title}</bdi>
                </h3>
                <p>
                  {t("detail.alsoUses")}{" "}
                  <bdi>
                    {shared
                      .slice(0, 3)
                      .map((s) => s.name)
                      .join(", ")}
                  </bdi>
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
