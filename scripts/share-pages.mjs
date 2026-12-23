/**
 * Runs after `vite build`. GitHub Pages answers 404 for any path without a
 * file, and link previews and search engines stop there. This gives every
 * public route a real page in dist/, with its own title, description and
 * preview picture, and lists them all in a sitemap.
 *
 * Visitors get the same app either way. A project added in /manage works at
 * once through public/404.html, and gets its page on the next build.
 *
 * Fails the build rather than publish a site with pages missing.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";
import { loadEnv } from "vite";
import { projectColor, projectScreen, shortCompany, splitLead } from "../src/components/detail/model.ts";
import { CARD, CARD_VERSION, cardHtml, cardLead, escapeHtml } from "./share-card.mjs";

const SITE = "https://mohammed.win";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");

/* ── Data ───────────────────────────────────────────────── */

async function load() {
  const env = loadEnv("production", ROOT);
  const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  const [projects, roles] = await Promise.all([
    db
      .from("projects")
      .select("slug, title:title_en, description:description_en, image_url, showcase_image_url, showcase_color, experience_id")
      .order("sort_order"),
    db
      .from("experiences")
      .select("id, slug, company_name, company_logo_url, role:role_en, description:description_en, start_date, end_date")
      .order("start_date", { ascending: false }),
  ]);
  for (const { error } of [projects, roles]) if (error) throw error;
  if (!projects.data.length || !roles.data.length) throw new Error("No projects or roles came back.");
  for (const { slug } of [...projects.data, ...roles.data]) {
    // Slugs become file paths.
    if (!/^[\w-]+$/.test(slug)) throw new Error(`Unsafe slug: ${slug}`);
  }
  return { projects: projects.data, roles: roles.data };
}

const month = (date) =>
  new Date(date).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** One entry per route. `card` is missing where the site's own picture does. */
function describe({ projects, roles }) {
  const pages = [
    {
      path: "/projects",
      title: "Projects",
      description: `${projects.length} projects by Mohammed Alajmi: web and mobile apps, APIs and developer packages.`,
    },
    {
      path: "/experience",
      title: "Experience",
      description: "Where Mohammed Alajmi has worked, in which roles, and what came out of each one.",
    },
  ];
  for (const p of projects) {
    pages.push({
      path: `/projects/${p.slug}`,
      title: p.title,
      description: p.description,
      card: {
        title: shortCompany(p.title, "en"),
        lead: cardLead(splitLead(p.description)[0]),
        color: projectColor(p),
        screens: [projectScreen(p)],
      },
    });
  }
  for (const r of roles) {
    const company = shortCompany(r.company_name, "en");
    const built = projects.filter((p) => p.experience_id === r.id).slice(0, 2);
    pages.push({
      path: `/experience/${r.slug}`,
      title: `${r.role} · ${company}`,
      description: r.description,
      card: {
        title: r.role,
        lead: `${company}\n${month(r.start_date)} to ${r.end_date ? month(r.end_date) : "present"}`,
        color: projectColor(built[0]),
        // The first project stands in front, so it is drawn last.
        screens: built.map(projectScreen).reverse(),
        logo: r.company_logo_url,
      },
    });
  }
  return pages;
}

/* ── Preview pictures ───────────────────────────────────── */

const images = new Map();

/** A picture as a data URI, or null when it can't be had: one dead link
    shouldn't stop the whole site from being published. */
function image(url) {
  if (!url) return null;
  if (!images.has(url)) images.set(url, readImage(url));
  return images.get(url);
}

async function readImage(url) {
  try {
    // Our own files may not be live yet, so they come from this build.
    if (url.startsWith(`${SITE}/`)) {
      const file = new URL(url).pathname;
      const type = file.endsWith(".png") ? "png" : file.endsWith(".webp") ? "webp" : "jpeg";
      return `data:image/${type};base64,${(await readFile(join(DIST, file))).toString("base64")}`;
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) throw new Error(`${res.status} ${type}`);
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch (error) {
    console.warn(`  ! left out ${url} (${error.message})`);
    return null;
  }
}

/** Playwright's own Chromium when it is installed, else the machine's Chrome. */
async function openBrowser() {
  try {
    return await chromium.launch();
  } catch {
    return chromium.launch({ channel: "chrome" }).catch(() => {
      throw new Error("No browser to draw with. Run: pnpm exec playwright-core install chromium-headless-shell");
    });
  }
}

async function draw(tab, card) {
  await tab.setContent(cardHtml(card), { waitUntil: "load" });
  const ready = await tab.evaluate(async () => {
    await Promise.all(Array.from(document.images, (i) => i.decode()));
    await document.fonts.ready;
    return document.fonts.check('600 20px "Space Grotesk"') && document.fonts.size > 0;
  });
  if (!ready) throw new Error("The card font did not load.");
  return tab.screenshot({ type: "jpeg", quality: 84 });
}

/** The same picture as published last time, if it is there. */
async function published(file) {
  const res = await fetch(SITE + file, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok || res.headers.get("content-type") !== "image/jpeg") return null;
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Pictures are named after what is on them. A changed one gets a new address,
 * which is what makes apps fetch it again. An unchanged one is taken from the
 * live site: a redraw differs by a few bytes, and would republish them all.
 */
async function addCards(pages) {
  let browser;
  let tab;
  let drawn = 0;
  try {
    for (const page of pages) {
      if (!page.card) continue;
      const card = {
        ...page.card,
        screens: (await Promise.all(page.card.screens.map(image))).filter(Boolean),
        logo: await image(page.card.logo),
      };
      const version = createHash("sha256").update(JSON.stringify([CARD_VERSION, card])).digest("hex").slice(0, 8);
      const file = `/og${page.path}-${version}.jpg`;
      let picture = await published(file);
      if (!picture) {
        browser ??= await openBrowser();
        tab ??= await browser.newPage({ viewport: CARD });
        picture = await draw(tab, card);
        drawn += 1;
      }
      await write(file, picture);
      page.image = SITE + file;
    }
  } finally {
    await browser?.close();
  }
  return drawn;
}

/* ── Pages ──────────────────────────────────────────────── */

async function write(path, body) {
  const file = join(DIST, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body);
}

/** Search results and previews cut descriptions around here anyway. */
const clip = (s, max = 200) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(" ", max))}…`);

/** The built index.html with this page's own tags in place of the home page's. */
function render(shell, { path, title, description, image: picture }) {
  const name = escapeHtml(`${title} | Mohammed Alajmi`);
  const text = escapeHtml(clip(description || `${title}, by Mohammed Alajmi.`));
  let html = shell;
  // A function, so "$&" in someone's copy stays just text.
  const swap = (pattern, to) => {
    if (!pattern.test(html)) throw new Error(`index.html no longer has ${pattern}`);
    html = html.replace(pattern, (_, before, after) => `${before}${to}${after}`);
  };
  const meta = (key, to) => swap(new RegExp(`(<meta\\s+(?:name|property)="${key}"\\s+content=")[^"]*(")`), to);

  swap(/(<title>)[^<]*(<\/title>)/, name);
  swap(/(<link rel="canonical" href=")[^"]*(")/, `${SITE}${path}`);
  meta("description", text);
  meta("og:url", `${SITE}${path}`);
  for (const site of ["og", "twitter"]) {
    meta(`${site}:title`, name);
    meta(`${site}:description`, text);
    if (picture) {
      meta(`${site}:image`, picture);
      meta(`${site}:image:alt`, name);
    }
  }
  if (picture) meta("og:image:secure_url", picture);
  // For readers that never run the app.
  swap(/(<div id="root"><\/div>)()/, `<noscript><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></noscript>`);
  return html;
}

const pages = describe(await load());
const drawn = await addCards(pages);

const shell = await readFile(join(DIST, "index.html"), "utf8");
for (const page of pages) {
  const html = render(shell, page);
  // `/projects/tamem` is answered by tamem.html with no redirect. A path that
  // is also a folder (`/projects`) needs an index inside it as well.
  await write(`${page.path}.html`, html);
  if (!page.card) await write(`${page.path}/index.html`, html);
}

const urls = ["/", ...pages.map((p) => p.path)].map((path) => `  <url><loc>${SITE}${path}</loc></url>`);
await write(
  "/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
);
console.log(`✓ ${pages.length} pages, ${pages.filter((p) => p.image).length} preview pictures (${drawn} new), sitemap`);
