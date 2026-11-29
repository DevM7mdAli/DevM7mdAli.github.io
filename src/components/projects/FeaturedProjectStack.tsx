import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
  type MotionValue,
} from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  FaArrowRight,
  FaBriefcase,
  FaExternalLinkAlt,
  FaGithub,
  FaStar,
} from "react-icons/fa";
import type { Project } from "../../lib/supabase";
import SkillIcon from "../Skills/SkillIcon";

/**
 * Curated studio palette for sticky showcase cards when a project does not set
 * a custom `showcase_color`. Distinct, saturated tones give stacked cards clear
 * visual separation as their rounded top edges peek out behind the active card.
 */
export const SHOWCASE_PRESET_COLORS = [
  "#0F9D7A", // Emerald
  "#6D28D9", // Violet
  "#1D5CE6", // Royal Blue
  "#D92D51", // Crimson Rose
  "#0B8494", // Deep Teal
  "#C86114", // Copper Amber
] as const;

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(
  rgb: [number, number, number],
  target: [number, number, number],
  amount: number,
): string {
  const r = Math.round(rgb[0] + (target[0] - rgb[0]) * amount);
  const g = Math.round(rgb[1] + (target[1] - rgb[1]) * amount);
  const b = Math.round(rgb[2] + (target[2] - rgb[2]) * amount);
  return `rgb(${r}, ${g}, ${b})`;
}

function buildShowcaseBackground(hex: string | null | undefined, index: number): string {
  const fallback = SHOWCASE_PRESET_COLORS[index % SHOWCASE_PRESET_COLORS.length];
  const rgb = (hex ? parseHex(hex) : null) ?? parseHex(fallback)!;
  const glow = mixRgb(rgb, [255, 255, 255], 0.14);
  const mid = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  const deep = mixRgb(rgb, [8, 10, 18], 0.42);
  return `radial-gradient(120% 85% at 50% -10%, ${glow} 0%, ${mid} 45%, ${deep} 100%)`;
}

function getMonogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "P";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

type StackCardProps = {
  project: Project;
  index: number;
  total: number;
  scrollYProgress: MotionValue<number>;
  reducedMotion: boolean;
};

function FeaturedStackCard({
  project,
  index,
  total,
  scrollYProgress,
  reducedMotion,
}: StackCardProps) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";
  const heroImage = project.showcase_image_url || project.image_url;
  const [imgState, setImgState] = useState<"loading" | "loaded" | "error">(
    heroImage ? "loading" : "error",
  );

  const isLast = index === total - 1;
  // Subtle depth recede as subsequent cards stack on top.
  const targetScale = isLast
    ? 1
    : Math.max(0.92, 1 - (total - 1 - index) * 0.025);
  const rangeStart = total > 1 ? index / total : 0;
  const scale = useTransform(
    scrollYProgress,
    [rangeStart, 1],
    reducedMotion || isLast ? [1, 1] : [1, targetScale],
  );

  const cardBg = buildShowcaseBackground(project.showcase_color, index);
  const stickyTopOffset = `calc(5.25rem + ${Math.min(index, 5) * 18}px)`;
  const shownSkills = project.skills.slice(0, 6);
  const hiddenSkillCount = Math.max(0, project.skills.length - shownSkills.length);

  return (
    <div
      className={isLast ? "sticky" : "sticky mb-8 sm:mb-12"}
      style={{
        top: stickyTopOffset,
        zIndex: index + 1,
      }}
    >
      <motion.article
        style={{
          scale,
          transformOrigin: "top center",
          background: cardBg,
        }}
        className="featured-showcase-card group relative overflow-hidden flex flex-col justify-between min-h-[500px] h-[68vh] sm:h-[75vh] lg:h-[80vh] max-h-[760px] px-5 pt-5 sm:px-10 sm:pt-8"
      >
        {/* Subtle architectural grid & ambient radial light */}
        <div className="featured-showcase-grid absolute inset-0 pointer-events-none" />
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[70%] h-56 rounded-full pointer-events-none"
          style={{
            background: "radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 70%)",
            filter: "blur(36px)",
          }}
        />

        {/* Top metadata bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="px-2.5 py-1 rounded-full font-semibold"
              style={{
                background: "rgba(0, 0, 0, 0.28)",
                border: "1px solid rgba(255, 255, 255, 0.18)",
                fontFamily: "var(--font-mono)",
                backdropFilter: "blur(10px)",
                WebkitBackdropFilter: "blur(10px)",
              }}
            >
              {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>

            {project.category && (
              <span
                className="px-3 py-1 rounded-full font-medium"
                style={{
                  background: "rgba(255, 255, 255, 0.14)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  fontFamily: "var(--font-mono)",
                  backdropFilter: "blur(10px)",
                  WebkitBackdropFilter: "blur(10px)",
                }}
              >
                {project.category.name}
              </span>
            )}

            {project.associated_work && (
              <Link
                to={`/experience/${project.associated_work.slug}`}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-colors hover:bg-black/45"
                style={{
                  background: "rgba(0, 0, 0, 0.26)",
                  border: "1px solid rgba(255, 255, 255, 0.16)",
                  fontFamily: "var(--font-mono)",
                  backdropFilter: "blur(10px)",
                  WebkitBackdropFilter: "blur(10px)",
                }}
              >
                <FaBriefcase size={10} />
                <span>{project.associated_work.company_name}</span>
              </Link>
            )}
          </div>

          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold"
            style={{
              background: "rgba(0, 0, 0, 0.28)",
              border: "1px solid rgba(255, 255, 255, 0.18)",
              fontFamily: "var(--font-mono)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
            }}
          >
            <FaStar size={10} className="text-amber-300" />
            <span>{t("projects.featuredBadge")}</span>
          </span>
        </div>

        {/* Center hero copy + actions */}
        <div className="relative z-20 flex flex-col items-center text-center gap-3 sm:gap-4 mt-4 sm:mt-5 max-w-3xl mx-auto">
          <Link
            to={`/projects/${project.slug}`}
            className="transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-xl px-2"
          >
            <h3
              className="text-3xl sm:text-5xl lg:text-[3.4rem] font-bold text-white leading-[1.08] tracking-tight drop-shadow-sm"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {project.title}
            </h3>
          </Link>

          <p className="text-sm sm:text-base lg:text-lg text-white/85 leading-relaxed max-w-2xl line-clamp-2 sm:line-clamp-3">
            {project.description}
          </p>

          {/* Actions + compact stack pills */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
            <Link
              to={`/projects/${project.slug}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all hover:scale-[1.02] active:scale-[0.99] shadow-lg"
              style={{
                background: "#ffffff",
                color: "#0a0a0a",
              }}
            >
              <span>{t("projects.viewDetails")}</span>
              <FaArrowRight
                size={11}
                style={{ transform: isRtl ? "scaleX(-1)" : undefined }}
              />
            </Link>

            {project.live_url && (
              <a
                href={project.live_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("projects.openLive", { title: project.title })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-white transition-all hover:bg-black/65"
                style={{
                  background: "rgba(10, 10, 10, 0.42)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  backdropFilter: "blur(12px)",
                  WebkitBackdropFilter: "blur(12px)",
                }}
              >
                <FaExternalLinkAlt size={11} />
                <span>{t("projects.visitLive")}</span>
              </a>
            )}

            {project.github_url && (
              <a
                href={project.github_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("projects.openRepo", { title: project.title })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-white transition-all hover:bg-black/65"
                style={{
                  background: "rgba(10, 10, 10, 0.42)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  backdropFilter: "blur(12px)",
                  WebkitBackdropFilter: "blur(12px)",
                }}
              >
                <FaGithub size={14} />
                <span>{t("projects.sourceCode")}</span>
              </a>
            )}
          </div>

          {shownSkills.length > 0 && (
            <div
              className="hidden sm:flex items-center justify-center gap-1.5 pt-0.5"
              aria-label={project.skills.map((s) => s.name).join(", ")}
            >
              {shownSkills.map((skill) => (
                <span
                  key={skill.id}
                  title={skill.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-white/95"
                  style={{
                    background: "rgba(0, 0, 0, 0.24)",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    backdropFilter: "blur(8px)",
                    WebkitBackdropFilter: "blur(8px)",
                  }}
                >
                  <SkillIcon skill={skill} size={13} />
                  <span>{skill.name}</span>
                </span>
              ))}
              {hiddenSkillCount > 0 && (
                <span
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold text-white/85"
                  style={{
                    background: "rgba(0, 0, 0, 0.24)",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontFamily: "var(--font-mono)",
                  }}
                  title={project.skills
                    .slice(shownSkills.length)
                    .map((s) => s.name)
                    .join(", ")}
                >
                  +{hiddenSkillCount}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Bottom hero showcase image stage */}
        <div className="relative z-10 flex-1 min-h-0 flex items-end justify-center pt-5 sm:pt-7 px-1 sm:px-6 overflow-hidden">
          {heroImage && imgState !== "error" ? (
            <Link
              to={`/projects/${project.slug}`}
              className="relative flex items-end justify-center h-full max-w-4xl w-full focus-visible:outline-none"
              tabIndex={-1}
              aria-hidden="true"
            >
              {imgState === "loading" && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-2 border-white/50 border-t-transparent animate-spin" />
                </div>
              )}
              <img
                src={heroImage}
                alt={project.title}
                onLoad={() => setImgState("loaded")}
                onError={() => setImgState("error")}
                className={`max-h-full w-auto max-w-full object-contain object-bottom rounded-t-2xl transition-all duration-500 ease-out group-hover:-translate-y-1.5 ${
                  imgState === "loaded" ? "opacity-100" : "opacity-0"
                }`}
                style={{
                  filter: "drop-shadow(0 24px 48px rgba(0, 0, 0, 0.42))",
                }}
              />
            </Link>
          ) : (
            <Link
              to={`/projects/${project.slug}`}
              tabIndex={-1}
              aria-hidden="true"
              className="w-full max-w-2xl h-full max-h-64 rounded-t-2xl flex flex-col items-center justify-center gap-3 transition-transform duration-500 group-hover:-translate-y-1.5"
              style={{
                background: "rgba(0, 0, 0, 0.22)",
                borderTop: "1px solid rgba(255, 255, 255, 0.22)",
                borderLeft: "1px solid rgba(255, 255, 255, 0.16)",
                borderRight: "1px solid rgba(255, 255, 255, 0.16)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
              }}
            >
              <span
                className="text-5xl sm:text-6xl font-bold text-white/90 tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {getMonogram(project.title)}
              </span>
              {project.category && (
                <span
                  className="text-xs uppercase tracking-widest text-white/60"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {project.category.name}
                </span>
              )}
            </Link>
          )}
        </div>
      </motion.article>
    </div>
  );
}

export default function FeaturedProjectStack({ projects }: { projects: Project[] }) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  if (projects.length === 0) return null;

  return (
    <div className="flex flex-col gap-5">
      {/* Subtle showcase eyebrow bar */}
      <div className="flex items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-2.5">
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: "var(--color-primary)" }}
          />
          <span className="section-label">{t("projects.featuredLabel")}</span>
        </div>
        {projects.length > 1 && (
          <span
            className="text-[11px] hidden sm:inline"
            style={{
              fontFamily: "var(--font-mono)",
              color: "var(--color-muted)",
              letterSpacing: "calc(0.08em * var(--tracking-scale))",
            }}
          >
            {t("projects.featuredHint")}
          </span>
        )}
      </div>

      {/* Sticky stack container — intentionally NO overflow-hidden so sticky works */}
      <div ref={containerRef} className="relative flex flex-col">
        {projects.map((project, index) => (
          <FeaturedStackCard
            key={project.id}
            project={project}
            index={index}
            total={projects.length}
            scrollYProgress={scrollYProgress}
            reducedMotion={reducedMotion}
          />
        ))}
      </div>
    </div>
  );
}
