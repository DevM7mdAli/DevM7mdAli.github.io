import { motion, AnimatePresence } from "motion/react";
import InfoPart from "./InfoPart";
import type { Project } from "../../lib/supabase";
import { EASE_OUT, STAGGER } from "../../motion/tokens";

/**
 * Shared card grid: the homepage archive, the index and the experience pages.
 *
 * Filtering is animated in place: leaving cards pop out of the flow (so the
 * survivors can slide straight into their new cells via `layout`) and new
 * cards rise in. `popLayout` needs every direct child to take a ref, which
 * motion.div does.
 */
export default function ProjectGrid({
  projects,
  staggerFrom,
  showFeaturedBadge = false,
  titleAs,
}: {
  projects: Project[];
  /** Cards from this index on stagger in (used after "load more"). */
  staggerFrom?: number;
  showFeaturedBadge?: boolean;
  titleAs?: "h2" | "h3" | "h4";
}) {
  return (
    <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
      <AnimatePresence mode="popLayout" initial={false}>
        {projects.map((project, i) => (
          <motion.div
            key={project.id}
            layout
            className="flex min-w-0"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.25, ease: EASE_OUT } }}
            transition={{
              duration: 0.6,
              ease: EASE_OUT,
              delay: staggerFrom != null && i >= staggerFrom ? (i - staggerFrom) * STAGGER : 0,
              layout: { duration: 0.55, ease: EASE_OUT },
            }}
          >
            <InfoPart
              project={project}
              index={i}
              showFeaturedBadge={showFeaturedBadge}
              titleAs={titleAs}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
