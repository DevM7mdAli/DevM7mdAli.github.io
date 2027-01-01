import { Fragment } from "react";
import { motion } from "motion/react";
import { EASE_OUT } from "../motion/tokens";

type Props = {
  /** Small mono label, e.g. "Skills". */
  label: string;
  /** The headline. Plain string; words rise in one by one. */
  title: string;
  /** Optional link (e.g. "view all"), sits at the far end of the title's line when both fit, below it otherwise. */
  aside?: React.ReactNode;
  id?: string;
};

const word = {
  hidden: { y: "105%" },
  visible: { y: "0%", transition: { duration: 0.9, ease: EASE_OUT } },
};

function Words({ text }: { text: string }) {
  return (
    <span className="block">
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          <span className="section-title-mask">
            <motion.span className="inline-block" variants={word}>
              {w}
            </motion.span>
          </span>
          {/* The space must sit between the masks: a trailing space inside an
              inline-block is collapsed away and the words run together. */}{" "}
        </Fragment>
      ))}
    </span>
  );
}

/**
 * The one header every homepage section uses: a small label with a hairline, a large display title that rises word by word, and an optional
 * link pushed to the far end of the title's line. Keeping it shared is what
 * makes the page read as one piece instead of five components.
 */
export default function SectionHeader({ label, title, aside, id }: Props) {
  return (
    <motion.header
      className="section-header"
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "0px 0px -15% 0px" }}
      transition={{ staggerChildren: 0.05 }}
    >
      <motion.div
        className="section-header-rule"
        variants={{
          hidden: { opacity: 0 },
          visible: { opacity: 1, transition: { duration: 0.6, ease: EASE_OUT } },
        }}
      >
        <span className="section-label">{label}</span>
        <motion.span
          aria-hidden
          className="section-header-line"
          variants={{
            hidden: { scaleX: 0 },
            visible: { scaleX: 1, transition: { duration: 1.2, ease: EASE_OUT } },
          }}
        />
      </motion.div>

      <div className="section-header-body">
        <h2 id={id} className="section-title">
          <Words text={title} />
        </h2>
        {aside && (
          <motion.div
            variants={{
              hidden: { opacity: 0, y: 16 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE_OUT, delay: 0.2 } },
            }}
          >
            {aside}
          </motion.div>
        )}
      </div>
    </motion.header>
  );
}
