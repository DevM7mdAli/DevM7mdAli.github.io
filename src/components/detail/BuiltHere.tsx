import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { Project } from "../../lib/supabase";
import SkillIcon from "../Skills/SkillIcon";
import NightScreen from "./NightScreen";
import SafeImg from "./SafeImg";
import { projectColor, projectScreen, splitLead } from "./model";
import "./experience.css";

const MAX_ICONS = 7;

const glow = (p: Project) => ({ "--glow": projectColor(p) }) as CSSProperties;

/** The project's cover, or its name when there is no image to show. */
function Cover({ project }: { project: Project }) {
  return (
    <span className="dt-cover">
      <SafeImg src={project.image_url} fallback={<bdi>{project.title}</bdi>} />
    </span>
  );
}

/**
 * Which row is active: the one hovered or focused, else the one nearest the
 * middle of the viewport. One rect read per scroll event; React hears about it
 * only when the answer changes.
 */
function useActiveRow(count: number) {
  const listRef = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  const held = useRef<{ row: number; by: "pointer" | "focus" } | null>(null);

  const follow = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const top = list.getBoundingClientRect().top;
    const middle = window.innerHeight / 2;
    const rows = Array.from(list.children as HTMLCollectionOf<HTMLElement>, (li) => ({
      start: top + li.offsetTop,
      end: top + li.offsetTop + li.offsetHeight,
    }));

    const kept = held.current && rows[held.current.row];
    // Focus stays put when the page is scrolled away from it; the light doesn't.
    if (kept && kept.end > 0 && kept.start < window.innerHeight) {
      setActive(held.current!.row);
      return;
    }
    let best = 0;
    let bestGap = Infinity;
    rows.forEach((r, i) => {
      const gap = Math.abs((r.start + r.end) / 2 - middle);
      if (gap < bestGap) {
        bestGap = gap;
        best = i;
      }
    });
    setActive(best);
  }, []);

  useEffect(() => {
    follow();
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [follow, count]);

  const hold = useCallback(
    (row: number, by: "pointer" | "focus") => {
      held.current = { row, by };
      follow();
    },
    [follow],
  );
  const release = useCallback(
    (by: "pointer" | "focus") => {
      if (held.current?.by !== by) return;
      held.current = null;
      follow();
    },
    [follow],
  );
  /** Tabbing scrolls rows under a resting mouse; that isn't a hover. */
  const focused = useCallback(() => held.current?.by === "focus", []);

  return { listRef, active, hold, release, focused };
}

function ProjectList({ projects }: { projects: Project[] }) {
  const id = useId();
  const { listRef, active, hold, release, focused } = useActiveRow(projects.length);

  return (
    <div className="dt-built">
      <ol ref={listRef} className="dt-rows" onPointerLeave={() => release("pointer")}>
        {projects.map((p, i) => (
          <li key={p.id} style={glow(p)} data-active={i === active || undefined}>
            <Link
              to={`/projects/${p.slug}`}
              className="dt-row"
              aria-labelledby={`${id}-t${i}`}
              aria-describedby={`${id}-d${i}`}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                if (focused() && !e.movementX && !e.movementY) return;
                hold(i, "pointer");
              }}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && hold(i, "focus")}
              onBlur={() => release("focus")}
            >
              <Cover project={p} />
              <h3 id={`${id}-t${i}`} className="dt-row-title">
                <bdi>{p.title}</bdi>
              </h3>
              <p id={`${id}-d${i}`} className="dt-row-lead">
                {splitLead(p.description)[0]}
              </p>
              {p.skills.length > 0 && (
                <span className="dt-row-icons" aria-hidden>
                  {p.skills.slice(0, MAX_ICONS).map((s) => (
                    <SkillIcon key={s.id} skill={s} size={16} />
                  ))}
                  {p.skills.length > MAX_ICONS && <span dir="ltr">+{p.skills.length - MAX_ICONS}</span>}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>

      <div className="dt-peek" aria-hidden>
        <div className="dt-peek-panel">
          {projects.map((p, i) => (
            <div key={p.id} className="dt-peek-slide" style={glow(p)} data-active={i === active || undefined}>
              <Cover project={p} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function OneProject({ project }: { project: Project }) {
  const { t } = useTranslation();
  return (
    <div className="dt-solo">
      <NightScreen src={projectScreen(project)} title={project.title} color={projectColor(project)} />
      <div>
        <h3 className="dt-solo-title">
          <bdi>{project.title}</bdi>
        </h3>
        <p className="dt-body">{project.description}</p>
        <Link
          to={`/projects/${project.slug}`}
          className="btn-signal dt-solo-link"
          aria-label={`${t("projects.view")}: ${project.title}`}
        >
          {t("projects.view")}
        </Link>
      </div>
    </div>
  );
}

/** What a role produced: a list beside a preview, or one project in full. */
export default function BuiltHere({ projects }: { projects: Project[] }) {
  const { t } = useTranslation();
  if (projects.length === 0) return null;
  return (
    <section className="dt-section" aria-labelledby="built-here">
      <h2 id="built-here" className="dt-heading">
        {t("detail.built")}
      </h2>
      {projects.length === 1 ? <OneProject project={projects[0]} /> : <ProjectList projects={projects} />}
    </section>
  );
}
