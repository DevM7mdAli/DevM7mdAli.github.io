import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { FaExternalLinkAlt, FaGithub, FaBriefcase, FaArrowRight } from "react-icons/fa";
import type { Project } from "../../lib/supabase";
import SkillChips from "./SkillChips";
import "./projects.css";

type InfoPartProps = {
  project: Project;
  showFeaturedBadge?: boolean;
  /** Position in the grid, shown as a two-digit mono index. */
  index?: number;
  /** Heading level of the title, so it nests under whatever section holds the grid. */
  titleAs?: "h2" | "h3" | "h4";
};

type ImgState = "loading" | "loaded" | "error";

function getMonogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "P";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * A project card, shared by the homepage archive, /projects and the
 * experience pages.
 *
 * The whole card is one press target leading to the project's detail page.
 * That's done with the `.card-press` / `.card-stretch` pattern rather than an
 * <a> around the card, because the card also links to the company and to the
 * live site, and anchors can't nest. The title's stretched pseudo-element
 * covers the card; every other action is raised above it with `.card-action`.
 */
export default function InfoPart({
  project,
  showFeaturedBadge = false,
  index,
  titleAs: Title = "h3",
}: InfoPartProps) {
  const {
    slug,
    title,
    description,
    image_url,
    github_url,
    live_url,
    associated_work,
    is_featured,
  } = project;
  const categoryName = project.category?.name ?? "";
  const [imgState, setImgState] = useState<ImgState>(image_url ? "loading" : "error");
  // Landscape screenshots fill the frame; logos, portraits and phone shots
  // are shown whole on a blurred copy of themselves instead of being cropped.
  const [fill, setFill] = useState(false);
  const { t } = useTranslation();

  return (
    <article className="archive-card card-press">
      <span className="archive-card-edge" aria-hidden />

      {/* Cover: 16:10 with an ambient blurred copy behind it, so wide
          screenshots and square logos both sit cleanly without letterboxing. */}
      <div className="archive-cover">
        {imgState === "loading" && <div className="archive-cover-loading" aria-hidden />}

        {image_url && imgState !== "error" && (
          <>
            {!fill && (
              <img
                src={image_url}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl pointer-events-none select-none transition-opacity duration-500"
                style={{ opacity: imgState === "loaded" ? 0.35 : 0 }}
              />
            )}
            <img
              src={image_url}
              alt=""
              width={1600}
              height={1000}
              loading="lazy"
              decoding="async"
              className={`archive-cover-img absolute inset-0 z-[1] w-full h-full ${
                fill ? "object-cover object-top" : "object-contain p-4"
              }`}
              style={{ opacity: imgState === "loaded" ? 1 : 0 }}
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                setFill(h > 0 && w / h >= 1.2 && w / h <= 2.4);
                setImgState("loaded");
              }}
              onError={() => setImgState("error")}
            />
          </>
        )}

        {imgState === "error" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="absolute inset-0 hero-grid opacity-80 pointer-events-none" />
            <div
              className="archive-cover-img relative w-16 h-16 rounded-full flex items-center justify-center text-xl font-semibold"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                boxShadow: "0 0 0 6px var(--color-surface-2), 0 0 0 7px var(--color-border)",
                color: "var(--color-text)",
                fontFamily: "var(--font-display)",
              }}
              aria-hidden
            >
              {getMonogram(title)}
            </div>
          </div>
        )}

        {showFeaturedBadge && is_featured && (
          <span className="archive-badge absolute top-3 end-3 z-[3]">
            <span className="archive-badge-dot" aria-hidden />
            {t("projects.featuredBadge")}
          </span>
        )}
      </div>

      <div className="flex flex-col flex-1 p-5 sm:p-6 gap-3">
        {(index != null || categoryName) && (
          <p className="archive-meta">
            {index != null && (
              <span style={{ color: "var(--color-signal)" }}>
                {String(index + 1).padStart(2, "0")}
              </span>
            )}
            {index != null && categoryName && (
              <span aria-hidden className="h-px w-4" style={{ background: "var(--color-border)" }} />
            )}
            {categoryName && <span className="truncate">{categoryName}</span>}
          </p>
        )}

        {/* The card's one semantic link; `.card-stretch` spreads its hit
            area over the entire card. */}
        <Title className="archive-card-title">
          <Link to={`/projects/${slug}`} className="card-stretch">
            {title}
          </Link>
        </Title>

        {/* Where it was built. Personal projects have no associated_work and
            simply omit this. */}
        {associated_work && (
          <Link
            to={`/experience/${associated_work.slug}`}
            className="archive-company card-action inline-flex items-center gap-1.5 text-xs w-fit"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            <FaBriefcase size={9} aria-hidden />
            <span>{associated_work.company_name}</span>
          </Link>
        )}

        {/* The wrapper takes the spare height. On the paragraph itself, flex-1
            would stretch it past the clamp and show a cut-off fourth line. */}
        <div className="flex-1">
          <p
            className="text-sm leading-relaxed line-clamp-3"
            style={{ color: "var(--color-muted)" }}
          >
            {description}
          </p>
        </div>

        {/* Icons rather than text pills: the icon row is a fixed height no
            matter how many technologies a project uses. */}
        {project.skills.length > 0 && (
          <div className="pt-1">
            <SkillChips skills={project.skills} max={5} size={30} />
          </div>
        )}

        <div
          className="flex items-center justify-between gap-2 mt-2 pt-4"
          style={{ borderTop: "1px solid var(--color-border)" }}
        >
          <span className="archive-cue" aria-hidden>
            {t("projects.viewDetails")}
            <FaArrowRight className="card-cue-arrow" size={10} />
          </span>

          <div className="flex items-center gap-1.5">
            {live_url && (
              <a
                href={live_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("projects.openLive", { title })}
                title={t("projects.view")}
                className="archive-icon-btn card-action"
              >
                <FaExternalLinkAlt size={11} />
              </a>
            )}
            {github_url && (
              <a
                href={github_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("projects.openRepo", { title })}
                title={t("projects.sourceCode")}
                className="archive-icon-btn card-action"
              >
                <FaGithub size={14} />
              </a>
            )}
            {!live_url && !github_url && (
              <span
                className="text-[11px] px-2.5 py-1 rounded-full uppercase"
                style={{
                  color: "var(--color-muted)",
                  border: "1px solid var(--color-border)",
                  fontFamily: "var(--font-mono)",
                  letterSpacing: "calc(0.08em * var(--tracking-scale))",
                }}
              >
                {t("projects.private")}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
