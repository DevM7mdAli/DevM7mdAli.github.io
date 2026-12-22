/**
 * Tailwind config for the CMS under /manage, consumed only by
 * src/manage/manage.css (via its `@config` directive).
 *
 * Why a second config: the landing page's stylesheet is render-blocking for
 * every public visitor, and the CMS has one user. This config produces a
 * utilities-only sheet (no `@tailwind base`, so no second preflight) that is
 * bundled into the lazy /manage chunk and injected into <head> only while a
 * /manage screen is mounted (see src/manage/shell/CmsRoot.tsx). The main
 * config excludes src/manage, so none of these classes reach the landing CSS.
 *
 * It inherits the main theme unchanged (MT colours, breakpoints sm 540 /
 * md 720 / lg 960 / xl 1140 / 2xl 1320) and only *adds* names, so any utility
 * that exists in both sheets is byte-identical. It scans every file whose
 * markup renders inside /manage — including the landing components the
 * editors' live previews embed — so the admin sheet is self-consistent and
 * a duplicated utility can never be re-ordered against a responsive variant
 * that only lives in the main sheet. Add a file here whenever a CMS screen
 * starts rendering another landing component.
 */
const base = require("./tailwind.config.js");

/** A site token as a Tailwind colour that still supports `/opacity`. */
const token = (name) =>
  `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: base.darkMode,
  content: [
    "./src/manage/**/*.{ts,tsx}",
    "./src/components/projects/SkillChips.tsx",
    "./src/components/projects/FeaturedProjectStack.tsx",
    "./src/components/projects/InfoPart.tsx",
    "./src/components/Experience/CompanyLogo.tsx",
    "./src/components/Skills/SkillIcon.tsx",
  ],
  // These names are hand-written classes in src/index.css with different
  // meanings than the semantic colours below would generate. Never emit them.
  blocklist: ["text-muted", "text-primary", "text-accent"],
  corePlugins: { preflight: false },
  theme: {
    ...base.theme,
    extend: {
      ...base.theme.extend,
      colors: {
        background: token("--color-bg"),
        foreground: token("--color-text"),
        surface: { DEFAULT: token("--color-surface"), 2: token("--color-surface-2") },
        card: { DEFAULT: token("--color-surface"), foreground: token("--color-text") },
        popover: { DEFAULT: token("--cms-popover"), foreground: token("--color-text") },
        primary: { DEFAULT: token("--color-signal"), foreground: token("--color-on-signal") },
        secondary: { DEFAULT: token("--color-surface-2"), foreground: token("--color-text") },
        muted: { DEFAULT: token("--color-surface-2"), foreground: token("--color-muted") },
        accent: { DEFAULT: token("--cms-hover"), foreground: token("--color-text") },
        selected: token("--cms-selected"),
        destructive: { DEFAULT: token("--cms-danger"), foreground: token("--cms-on-danger") },
        border: token("--color-border"),
        "border-strong": token("--cms-border-strong"),
        input: token("--cms-input-border"),
        ring: token("--color-signal"),
      },
      borderRadius: {
        // The CMS radius scale. Use these, not rounded-sm/md/lg.
        chip: "6px", // badges, kbd, menu items, tooltips
        control: "10px", // buttons, inputs, selects, menus/popovers
        panel: "14px", // cards, tables, dialogs, sheets, command palette
      },
      fontFamily: {
        ...base.theme.extend.fontFamily,
        cms: ["var(--font-body)"],
        display: ["var(--font-display)"],
        mono: ["var(--font-mono)"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
        13: ["0.8125rem", { lineHeight: "1.25rem" }],
      },
      boxShadow: {
        popover: "var(--cms-shadow-popover)",
        panel: "var(--cms-shadow-panel)",
      },
      zIndex: {
        sticky: "20",
        overlay: "50",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
