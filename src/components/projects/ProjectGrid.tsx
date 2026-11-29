import { motion, AnimatePresence } from "framer-motion";
import InfoPart from "./InfoPart";
import type { Project } from "../../lib/supabase";

/** Shared card grid — used by the home section, the index and detail pages. */
export default function ProjectGrid({
  projects,
  staggerFrom,
  showFeaturedBadge = false,
}: {
  projects: Project[];
  staggerFrom?: number;
  showFeaturedBadge?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <AnimatePresence mode="popLayout">
        {projects.map((project, i) => (
          <motion.div
            key={project.id}
            className="flex"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{
              duration: 0.3,
              delay:
                staggerFrom != null && i >= staggerFrom ? (i - staggerFrom) * 0.07 : 0,
            }}
          >
            <InfoPart project={project} showFeaturedBadge={showFeaturedBadge} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
