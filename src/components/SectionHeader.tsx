import { Fragment } from "react";
import { motion } from "motion/react";
import { EASE_OUT } from "../motion/tokens";

type Props = {
  /** Two-digit chapter number shown before the label, e.g. "02". */
  index: string;
  /** Small mono label, e.g. "What I use". */
  label: string;
  /** The headline. Plain string; words rise in one by one. */
  title: string;
  /** Optional second headline line, shown muted. */
  titleMuted?: string;
  /** Optional supporting copy, sits to the end side on large screens. */
  subtitle?: string;
  /** Extra content under the subtitle (e.g. a "view all" link). */
  aside?: React.ReactNode;
  id?: string;
};

const word = {
  hidden: { y: "105%" },
  visible: { y: "0%", transition: { duration: 0.9, ease: EASE_OUT } },
};

function Words({ text, muted }: { text: string; muted?: boolean }) {
  return (
    <span className="block" style={muted ? { color: "var(--color-muted)" } : undefined}>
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
 * The one header every homepage section uses: a numbered chapter label with a
 * hairline, a large display title that rises word by word, and supporting
 * copy pushed to the end side on wide screens. Keeping it shared is what
 * makes the page read as one piece instead of five components.
 */
export default function SectionHeader({ index, label, title, titleMuted, subtitle, aside, id }: Props) {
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
        <span className="section-label" style={{ color: "var(--color-signal)" }}>
          {index}
        </span>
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
          {titleMuted && <Words text={titleMuted} muted />}
        </h2>
        {(subtitle || aside) && (
          <motion.div
            className="section-header-aside"
            variants={{
              hidden: { opacity: 0, y: 16 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE_OUT, delay: 0.2 } },
            }}
          >
            {subtitle && <p>{subtitle}</p>}
            {aside}
          </motion.div>
        )}
      </div>
    </motion.header>
  );
}
