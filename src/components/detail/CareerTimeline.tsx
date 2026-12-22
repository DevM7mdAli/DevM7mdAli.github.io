import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { Experience } from "../../lib/supabase";
import { formatMonthYear } from "../../utils/date";
import { careerLayout, shortCompany, type CareerBar } from "./model";
import "./experience.css";

/** Px: padding inside a bar, gap before a name beside one, air between roles. */
const PAD = 10;
const GAP = 8;
const AIR = 12;
/** Px a year tick needs before its neighbour gets in the way. */
const YEAR_ROOM = 44;

type Side = "in" | "after" | "before";
type Spot = { lane: number; side: Side };

/**
 * Lanes and name positions in real pixels. A share of the track is not enough
 * to go by: the name that fits beside its bar on a desktop runs into the next
 * role on a phone, so each one is placed by its measured width.
 */
function place(bars: CareerBar[], labels: number[], track: number): Spot[] {
  const laneEnds: number[] = [];
  return bars.map((bar, i) => {
    let from = (bar.start / 100) * track;
    let to = from + (bar.width / 100) * track;
    const label = labels[i] ?? 0;
    let side: Side = "in";
    if (label + PAD * 2 > to - from) {
      side = to + GAP + label <= track || from - GAP - label < 0 ? "after" : "before";
      if (side === "after") to += GAP + label;
      else from -= GAP + label;
    }
    let lane = laneEnds.findIndex((end) => end + AIR <= from);
    if (lane < 0) lane = laneEnds.push(0) - 1;
    laneEnds[lane] = to;
    return { lane, side };
  });
}

type Props = { roles: Experience[]; current: string; locale: string };

/** Every role on one time axis; each bar opens its role. */
export default function CareerTimeline({ roles, current, locale }: Props) {
  const { t } = useTranslation();
  const { bars, years } = useMemo(() => careerLayout(roles), [roles]);
  const listRef = useRef<HTMLOListElement>(null);
  const [measured, setMeasured] = useState<{ track: number; spots: Spot[] }>({ track: 0, spots: [] });

  // Runs before paint, then again only when the track or the fonts change.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const track = list.offsetWidth;
      const labels = Array.from(list.querySelectorAll<HTMLElement>(".dt-career-name"), (el) => el.offsetWidth);
      setMeasured({ track, spots: place(bars, labels, track) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [bars, locale]);

  if (bars.length === 0) return null;

  const { track, spots } = measured;
  const lanes = Math.max(1, ...spots.map((s) => s.lane + 1));
  const yearPx = years.length > 1 ? ((years[1].at - years[0].at) / 100) * track : track;
  const every = Math.max(1, Math.ceil(YEAR_ROOM / Math.max(1, yearPx)));

  return (
    <nav className="dt-career" aria-label={t("detail.career")}>
      <div className="dt-career-track" style={{ height: `calc(${lanes} * var(--lane) + 1rem)` }}>
        {years.map((y) => (
          <span key={y.year} className="dt-career-tick" style={{ insetInlineStart: `${y.at}%` }} aria-hidden />
        ))}
        <ol ref={listRef}>
          {bars.map(({ exp, start, width }, i) => {
            const { lane, side } = spots[i] ?? { lane: 0, side: "in" };
            const dates = `${formatMonthYear(exp.start_date, locale)} – ${
              exp.end_date ? formatMonthYear(exp.end_date, locale) : t("experience.present")
            }`;
            return (
              <li
                key={exp.id}
                style={{
                  insetInlineStart: `${start}%`,
                  width: `${width}%`,
                  top: `calc(${lane} * var(--lane) + 0.5rem)`,
                }}
              >
                <Link
                  to={`/experience/${exp.slug}`}
                  className="dt-career-bar"
                  data-side={side}
                  aria-current={exp.slug === current ? "page" : undefined}
                  aria-label={`${exp.company_name}, ${exp.role}, ${dates}`}
                >
                  {/* A bdi takes its own direction, which would flip the inline
                      insets of a Latin name on an Arabic page: place the span. */}
                  <span className="dt-career-name">
                    <bdi>{shortCompany(exp.company_name, locale)}</bdi>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="dt-career-years" aria-hidden>
        {years.map((y, i) =>
          // A year that has only just begun would hang off the end of the track.
          i % every === 0 && y.at < 100 - (YEAR_ROOM / Math.max(YEAR_ROOM, track)) * 100 ? (
            <span key={y.year} style={{ insetInlineStart: `${y.at}%` }}>
              {y.year}
            </span>
          ) : null,
        )}
      </div>
    </nav>
  );
}
