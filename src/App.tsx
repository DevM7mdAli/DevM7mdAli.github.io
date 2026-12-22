import Cursor from "./components/Cursor";
import NavBar from "./components/NavBar";
import AboutCard from "./components/About/AboutCard";
import Skills from "./components/Skills/Skills";
import ExperienceSection from "./components/Experience/ExperienceSection";
import ProjectCard from "./components/projects/ProjectCard";
import {
  createBrowserRouter,
  Route,
  createRoutesFromElements,
  RouterProvider,
} from "react-router-dom";
import Error404 from "./components/Error";
import Footer from "./components/Footer";
import ContactForm from "./components/ContactMe/ContactForm";
import { lazy, Suspense } from "react";

/**
 * The admin is auth-gated and visited by exactly one person, but it was being
 * bundled into the entry chunk every public visitor downloads — five manager
 * screens, their modals, and now a drag-and-drop library. Splitting it out
 * means that code is fetched only when /manage is actually opened.
 */
const ManageLayout = lazy(() => import("./manage/shell/ManageLayout"));
const ManageLogin = lazy(() => import("./manage/shell/LoginPage"));
const ManageNotFound = lazy(() => import("./manage/shell/NotFoundPage"));
const ManageRouteError = lazy(() =>
  import("./manage/shell/NotFoundPage").then((m) => ({ default: m.RouteErrorPage })),
);
// One chunk per CMS screen. Phase 2 replaces these files, not this table.
const OverviewPage = lazy(() => import("./manage/resources/overview/OverviewPage"));
const ProjectsListPage = lazy(() => import("./manage/resources/projects/ProjectsListPage"));
const ProjectEditorPage = lazy(() => import("./manage/resources/projects/ProjectEditorPage"));
const ExperiencesListPage = lazy(() => import("./manage/resources/experiences/ExperiencesListPage"));
const ExperienceEditorPage = lazy(() => import("./manage/resources/experiences/ExperienceEditorPage"));
const SkillsPage = lazy(() => import("./manage/resources/skills/SkillsPage"));
const CategoriesPage = lazy(() => import("./manage/resources/skills/CategoriesPage"));
const ProfilePage = lazy(() => import("./manage/resources/profile/ProfilePage"));
// Dev-only living style guide for the CMS kit; `import.meta.env.DEV` is
// false in production, so the route and its chunk are dropped from the build.
const KitPage = import.meta.env.DEV ? lazy(() => import("./manage/dev/KitPage")) : null;

/** Suspense boundary for every lazily loaded route (sub-pages and admin). */
function RouteChunk({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-screen w-full flex items-center justify-center"
          style={{ background: "var(--color-bg)" }}
        >
          <div
            className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: "var(--color-muted)" }}
          />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
// Sub-pages are split out too: a first visit lands on the homepage, so the
// index/detail screens are fetched only when one is actually opened.
const ExperienceIndex = lazy(() => import("./pages/ExperienceIndex"));
const ExperienceDetail = lazy(() => import("./pages/ExperienceDetail"));
const ProjectIndex = lazy(() => import("./pages/ProjectIndex"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
import { useProfile } from "./hooks/useProfile";
import { getLenis, useSmoothScroll } from "./hooks/useSmoothScroll";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Vertical rhythm between homepage chapters (replaces the old dot rule). */
function SectionGap() {
  return <div aria-hidden className="h-28 sm:h-40" />;
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<Error404 />}>
      <Route index element={<HolderElement />} />
      <Route path="experience" element={<RouteChunk><ExperienceIndex /></RouteChunk>} />
      <Route path="experience/:slug" element={<RouteChunk><ExperienceDetail /></RouteChunk>} />
      <Route path="projects" element={<RouteChunk><ProjectIndex /></RouteChunk>} />
      <Route path="projects/:slug" element={<RouteChunk><ProjectDetail /></RouteChunk>} />
      {/* CMS. The layout owns the auth guard and an inner Suspense, so page
          chunks load inside the shell. `handle.crumb` (a `cms` i18n key)
          drives the breadcrumbs. */}
      <Route path="manage/login" element={<RouteChunk><ManageLogin /></RouteChunk>} />
      <Route path="manage" element={<RouteChunk><ManageLayout /></RouteChunk>}>
        <Route errorElement={<ManageRouteError />}>
          <Route index element={<OverviewPage />} handle={{ crumb: "common.nav.overview" }} />
          <Route path="projects" handle={{ crumb: "common.nav.projects" }}>
            <Route index element={<ProjectsListPage />} />
            <Route path="new" element={<ProjectEditorPage />} handle={{ crumb: "common.crumbs.new" }} />
            <Route path=":id" element={<ProjectEditorPage />} handle={{ crumb: "common.crumbs.edit" }} />
          </Route>
          <Route path="experience" handle={{ crumb: "common.nav.experience" }}>
            <Route index element={<ExperiencesListPage />} />
            <Route path="new" element={<ExperienceEditorPage />} handle={{ crumb: "common.crumbs.new" }} />
            <Route path=":id" element={<ExperienceEditorPage />} handle={{ crumb: "common.crumbs.edit" }} />
          </Route>
          <Route path="skills" element={<SkillsPage />} handle={{ crumb: "common.nav.skills" }} />
          <Route path="categories" element={<CategoriesPage />} handle={{ crumb: "common.nav.categories" }} />
          <Route path="profile" element={<ProfilePage />} handle={{ crumb: "common.nav.profile" }} />
          {KitPage && <Route path="_kit" element={<KitPage />} handle={{ crumb: "common.brand.tagline" }} />}
          <Route path="*" element={<ManageNotFound />} />
        </Route>
      </Route>
    </Route>,
  ),
);

function App() {
  return <RouterProvider router={router} />;
}

/**
 * Arriving at "/#section" from another route: jump there (no glide, like a
 * normal page load) and keep re-pinning while sections above it are still
 * loading data and growing, so the target doesn't drift away underneath.
 */
function useScrollToHash() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const pin = () => {
      const el = document.getElementById(id);
      if (!el) return;
      const lenis = getLenis();
      if (lenis) {
        // Lenis caches the scroll limit; re-measure first or a page that is
        // still growing clamps the jump short.
        lenis.resize();
        lenis.scrollTo(el, { immediate: true, force: true });
      }
      else el.scrollIntoView({ block: "start" });
    };
    const start = window.setTimeout(pin, 60);
    const ro = new ResizeObserver(pin);
    ro.observe(document.body);
    // The user takes over the moment they scroll themselves.
    const release = () => ro.disconnect();
    const stop = window.setTimeout(release, 2500);
    window.addEventListener("wheel", release, { once: true, passive: true });
    window.addEventListener("touchstart", release, { once: true, passive: true });
    window.addEventListener("keydown", release, { once: true });
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(stop);
      release();
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
      window.removeEventListener("keydown", release);
    };
  }, [hash]);
}

function HolderElement() {
  const profile = useProfile();
  useSmoothScroll();
  useScrollToHash();

  return (
    <div
      className="flex flex-col min-h-screen"
      style={{ fontFamily: "var(--font-body)", background: "var(--color-bg)", color: "var(--color-text)" }}
    >
      <Cursor />
      <NavBar />

      <main className="w-full">
        <AboutCard
          resumeLink={profile.resumeLink}
          linkedLink={profile.linkedLink}
          GitHubLink={profile.GitHubLink}
          XLink={profile.XLink}
          Email={profile.Email}
          customAboutEn={profile.about_en}
          customAboutAr={profile.about_ar}
          about="about.body"
        />

        <div className="flex flex-col px-6 sm:px-10 lg:px-16 max-w-7xl mx-auto pb-24">
          <SectionGap />
          <Skills />
          <SectionGap />
          <ExperienceSection />
          <SectionGap />
          <ProjectCard />
          <SectionGap />
          <ContactForm />
        </div>
      </main>

      <Footer
        linkedLink={profile.linkedLink}
        GitHubLink={profile.GitHubLink}
        XLink={profile.XLink}
        Email={profile.Email}
      />
    </div>
  );
}

export default App;
