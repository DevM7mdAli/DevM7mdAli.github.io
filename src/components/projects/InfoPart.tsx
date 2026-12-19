import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  FaExternalLinkAlt,
  FaGithub,
  FaBriefcase,
  FaArrowRight,
  FaStar,
} from "react-icons/fa";
import type { Project } from "../../lib/supabase";
import SkillChips from "./SkillChips";

type InfoPartProps = {
  project: Project;
  showFeaturedBadge?: boolean;
};

type ImgState = "loading" | "loaded" | "error";

function getMonogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "P";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * A project card.
 *
 * The whole card is one press target leading to the project's detail page.
 * That's done with the `.card-press` / `.card-stretch` pattern rather than an
 * <a> around the card, because the card also links to the company and to the
 * live site — and anchors can't nest. The title's stretched pseudo-element
 * covers the card; every other action is raised above it with `.card-action`.
 */
export default function InfoPart({ project, showFeaturedBadge = false }: InfoPartProps) {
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
  const [imgState, setImgState] = useState<ImgState>(
    image_url ? "loading" : "error",
  );
  const { t } = useTranslation();

  const iconAction = {
    border: "1px solid var(--color-border)",
    color: "var(--color-muted)",
    background: "var(--color-surface-2)",
  } as const;

  const hoverIn = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.borderColor = "var(--color-primary)";
    e.currentTarget.style.color = "var(--color-text)";
  };
  const hoverOut = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.borderColor = "var(--color-border)";
    e.currentTarget.style.color = "var(--color-muted)";
  };

  return (
    <motion.div
      whileHover={{ y: -6 }}
      transition={{ type: "spring", stiffness: 280, damping: 22 }}
      className="project-card card-press flex flex-col w-full h-full"
    >
      {/* Cover — 16:10 with ambient blurred backdrop so both wide screenshots
          and square/portrait logos look crisp with zero harsh letterboxing. */}
      <div
        className="relative overflow-hidden aspect-[16/10] flex items-center justify-center border-b"
        style={{
          background: "var(--color-surface-2)",
          borderColor: "var(--color-border)",
        }}
      >
        {/* Top badges */}
        <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
          {categoryName ? (
            <span
              className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
              style={{
                background: "rgba(12, 12, 12, 0.68)",
                color: "#f5f5f5",
                border: "1px solid rgba(255, 255, 255, 0.14)",
                fontFamily: "var(--font-mono)",
                letterSpacing: "calc(0.05em * var(--tracking-scale))",
                backdropFilter: "blur(10px)",
                WebkitBackdropFilter: "blur(10px)",
              }}
            >
              {categoryName}
            </span>
          ) : (
            <span />
          )}

          {showFeaturedBadge && is_featured && (
            <span
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-full"
              style={{
                background: "rgba(12, 12, 12, 0.72)",
                color: "#fcd34d",
                border: "1px solid rgba(252, 211, 77, 0.3)",
                fontFamily: "var(--font-mono)",
                backdropFilter: "blur(10px)",
                WebkitBackdropFilter: "blur(10px)",
              }}
            >
              <FaStar size={9} />
              <span>{t("projects.featuredBadge")}</span>
            </span>
          )}
        </div>

        {imgState === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div
              className="w-7 h-7 rounded-full border-2 animate-spin"
              style={{
                borderColor: "var(--color-muted)",
                borderTopColor: "transparent",
              }}
            />
          </div>
        )}

        {image_url && imgState !== "error" && (
          <>
            {imgState === "loaded" && (
              <img
                src={image_url}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-30 pointer-events-none select-none"
              />
            )}
            <img
              src={image_url}
              alt=""
              className={`card-zoom z-[1] w-full h-full object-contain p-3 ${
                imgState === "loaded" ? "relative opacity-100" : "absolute inset-0 opacity-0"
              }`}
              onLoad={() => setImgState("loaded")}
              onError={() => setImgState("error")}
            />
          </>
        )}

        {imgState === "error" && (
          <div className="relative w-full h-full flex flex-col items-center justify-center gap-2 px-4">
            <div className="absolute inset-0 hero-grid opacity-80 pointer-events-none" />
            <div
              className="relative w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-bold"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                color: "var(--color-text)",
                fontFamily: "var(--font-display)",
              }}
            >
              {getMonogram(title)}
            </div>
            {categoryName && (
              <span
                className="relative text-[10px] uppercase"
                style={{
                  fontFamily: "var(--font-mono)",
                  letterSpacing: "calc(0.14em * var(--tracking-scale))",
                  color: "var(--color-muted)",
                  opacity: 0.7,
                }}
              >
                {categoryName}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-5 sm:p-6 gap-3">
        {/* The card's one semantic link. `.card-stretch` extends its hit area
            over the entire card. */}
        <Link
          to={`/projects/${slug}`}
          className="card-stretch text-lg font-semibold leading-snug tracking-tight"
          style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
        >
          {title}
        </Link>

        {/* Where it was built. Personal projects have no associated_work and
            simply omit this — the relationship is optional by design. */}
        {associated_work && (
          <Link
            to={`/experience/${associated_work.slug}`}
            className="card-action inline-flex items-center gap-1.5 text-xs w-fit transition-colors"
            style={{ color: "var(--color-muted)", fontFamily: "var(--font-mono)" }}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLElement).style.color = "var(--color-accent)")
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLElement).style.color = "var(--color-muted)")
            }
          >
            <FaBriefcase size={9} />
            <span>{associated_work.company_name}</span>
          </Link>
        )}

        <p
          className="text-sm leading-relaxed line-clamp-3 flex-1"
          style={{ color: "var(--color-muted)" }}
        >
          {description}
        </p>

        {/* Icons rather than text pills: five names wrap to three lines and
            bury the description, whereas the icon row is a fixed height no
            matter how many technologies a project uses. */}
        {project.skills.length > 0 && (
          <div className="pt-1">
            <SkillChips skills={project.skills} max={5} size={30} />
          </div>
        )}

        {/* Affordance row: the cue on the left says the card is pressable; the
            icons on the right are the secondary escapes. */}
        <div
          className="flex items-center justify-between gap-2 mt-2 pt-3.5"
          style={{ borderTop: "1px solid var(--color-border)" }}
        >
          <span
            className="card-cue flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: "var(--color-muted)", fontFamily: "var(--font-mono)" }}
          >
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
                className="card-action flex items-center justify-center w-8 h-8 rounded-lg transition-all"
                style={iconAction}
                onMouseEnter={hoverIn}
                onMouseLeave={hoverOut}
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
                className="card-action flex items-center justify-center w-8 h-8 rounded-lg transition-all"
                style={iconAction}
                onMouseEnter={hoverIn}
                onMouseLeave={hoverOut}
              >
                <FaGithub size={13} />
              </a>
            )}
            {!live_url && !github_url && (
              <span
                className="text-xs px-2.5 py-1 rounded-lg"
                style={{
                  color: "var(--color-muted)",
                  border: "1px solid var(--color-border)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {t("projects.private")}
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
