import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  fetchAdminProjects,
  fetchCategories,
  fetchAdminSkills,
  createProject,
  updateProject,
  deleteProject,
  reorderProjects,
  setProjectFeatured,
  createCategory,
  uploadAssetFile,
  fetchAdminExperiences,
  slugify,
  type Project,
  type CreateProjectPayload,
} from "../../lib/supabase";
import {
  FaPlus,
  FaEdit,
  FaTrash,
  FaSearch,
  FaUpload,
  FaExternalLinkAlt,
  FaGithub,
  FaSpinner,
  FaTimes,
  FaCheck,
  FaGripVertical,
  FaStar,
  FaRegStar,
} from "react-icons/fa";
import { motion, AnimatePresence } from "framer-motion";
import { DragDropProvider } from "@dnd-kit/react";
import { move } from "@dnd-kit/helpers";
import SortableCard from "./SortableCard";
import SkillChips from "../projects/SkillChips";
import SkillIcon from "../Skills/SkillIcon";
import { SHOWCASE_PRESET_COLORS } from "../projects/FeaturedProjectStack";

/* Stable empty reference. `useQuery({...})` destructured as `data = []` mints a
   fresh array on every render when data is undefined, which makes it useless as
   a useEffect dependency — the effect refires forever. */
const NO_PROJECTS: Project[] = [];

export default function ProjectsManager() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form State
  const [activeTab, setActiveTab] = useState<"en" | "ar">("en");
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [descEn, setDescEn] = useState("");
  const [descAr, setDescAr] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [experienceId, setExperienceId] = useState<string>("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [showcaseImageUrl, setShowcaseImageUrl] = useState("");
  const [showcaseColor, setShowcaseColor] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingShowcase, setUploadingShowcase] = useState(false);

  // Inline Category / Tag Creation State
  const [newCatEn, setNewCatEn] = useState("");
  const [newCatAr, setNewCatAr] = useState("");
  const [showAddCat, setShowAddCat] = useState(false);

  const [skillFilter, setSkillFilter] = useState("");

  const [formError, setFormError] = useState("");
  const [orderError, setOrderError] = useState("");

  // Local mirror of the server order. Dragging updates this first so the card
  // moves under the cursor; the write follows and rolls back on failure.
  const [orderedProjects, setOrderedProjects] = useState<Project[]>([]);

  // Queries
  const { data, isLoading } = useQuery({
    queryKey: ["admin-projects"],
    queryFn: fetchAdminProjects,
  });
  const projects = data ?? NO_PROJECTS;

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: fetchCategories,
  });

  const { data: skills = [] } = useQuery({
    queryKey: ["admin-skills"],
    queryFn: fetchAdminSkills,
  });

  const { data: experiences = [] } = useQuery({
    queryKey: ["admin-experiences"],
    queryFn: fetchAdminExperiences,
  });

  // Mutations
  // Depends on `data`, not the defaulted array: TanStack keeps `data`
  // referentially stable across renders via structural sharing.
  useEffect(() => {
    if (data) setOrderedProjects(data);
  }, [data]);

  const reorderMutation = useMutation({
    mutationFn: reorderProjects,
    onSuccess: () => {
      setOrderError("");
      queryClient.invalidateQueries({ queryKey: ["admin-projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => {
      setOrderedProjects(projects); // put it back where the server still has it
      setOrderError(err.message);
    },
  });

  const featuredMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      setProjectFeatured(id, next),
    onMutate: ({ id, next }) => {
      setOrderError("");
      setOrderedProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, is_featured: next } : p)),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => {
      setOrderedProjects(projects);
      setOrderError(t("manage.projects.featuredFailed", { error: err.message }));
    },
  });

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      closeModal();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateProjectPayload }) =>
      updateProject(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      closeModal();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setDeleteConfirmId(null);
    },
  });

  const categoryMutation = useMutation({
    mutationFn: ({ en, ar }: { en: string; ar: string }) => createCategory(en, ar),
    onSuccess: (newCat) => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setCategoryId(String(newCat.id));
      setNewCatEn("");
      setNewCatAr("");
      setShowAddCat(false);
    },
  });

  const openModal = (project?: Project) => {
    setFormError("");
    if (project) {
      setEditingProject(project);
      setTitleEn(project.title_en || project.title || "");
      setTitleAr(project.title_ar || project.title || "");
      setDescEn(project.description_en || project.description || "");
      setDescAr(project.description_ar || project.description || "");
      setImageUrl(project.image_url || "");
      setGithubUrl(project.github_url || "");
      setLiveUrl(project.live_url || "");
      setCategoryId(String(project.category?.id ?? project.category_id ?? ""));
      setExperienceId(project.experience_id ?? "");
      setSlug(project.slug || "");
      setSlugTouched(true);
      setSelectedSkillIds((project.skills ?? []).map((sk) => sk.id));
      setIsFeatured(Boolean(project.is_featured));
      setShowcaseImageUrl(project.showcase_image_url || "");
      setShowcaseColor(project.showcase_color || "");
    } else {
      setEditingProject(null);
      setTitleEn("");
      setTitleAr("");
      setDescEn("");
      setDescAr("");
      setImageUrl("");
      setGithubUrl("");
      setLiveUrl("");
      setCategoryId("");
      setExperienceId("");
      setSlug("");
      setSlugTouched(false);
      setSelectedSkillIds([]);
      setIsFeatured(false);
      setShowcaseImageUrl("");
      setShowcaseColor("");
      setSkillFilter("");
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProject(null);
    setFormError("");
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImage(true);
      const url = await uploadAssetFile(file, "projects");
      setImageUrl(url);
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleShowcaseUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingShowcase(true);
      const url = await uploadAssetFile(file, "projects/showcase");
      setShowcaseImageUrl(url);
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setUploadingShowcase(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() && !titleAr.trim()) {
      setFormError("Project title is required in at least one language.");
      return;
    }

    const finalSlug =
      (slugTouched ? slugify(slug) : "") || slugify(titleEn || titleAr);
    if (!finalSlug) {
      setFormError("Could not build a URL slug. Add an English title or set one manually.");
      return;
    }

    const payload: CreateProjectPayload = {
      slug: finalSlug,
      title_en: titleEn.trim() || titleAr.trim(),
      title_ar: titleAr.trim() || titleEn.trim(),
      description_en: descEn.trim() || descAr.trim(),
      description_ar: descAr.trim() || descEn.trim(),
      image_url: imageUrl.trim() || null,
      github_url: githubUrl.trim() || null,
      live_url: liveUrl.trim() || null,
      category_id: categoryId ? Number(categoryId) : null,
      experience_id: experienceId || null,
      is_featured: isFeatured,
      showcase_image_url: showcaseImageUrl.trim() || null,
      showcase_color: showcaseColor.trim() || null,
      skill_ids: selectedSkillIds,
    };

    if (editingProject) {
      updateMutation.mutate({ id: editingProject.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const filteredProjects = orderedProjects.filter((p) => {
    const query = search.toLowerCase();
    const categoryName = p.category?.name || p.category?.name_en || p.category?.name_ar || p.category?.slug || "";
    const skillNames = (p.skills ?? []).map((sk) => sk.name).join(" ");
    return (
      p.title?.toLowerCase().includes(query) ||
      p.description?.toLowerCase().includes(query) ||
      categoryName.toLowerCase().includes(query)
    );
  });

  /**
   * Reordering a *filtered* list silently corrupts the order: the visible
   * cards are a subset, so writing positions 0..N renumbers them straight over
   * the top of whatever is currently hidden. Dragging is therefore only
   * offered on the full list, and the UI says so rather than just going dead.
   */
  const listIsUnfiltered = search.trim() === "";
  const dragEnabled = listIsUnfiltered && !reorderMutation.isPending;
  const featuredCount = orderedProjects.filter((p) => p.is_featured).length;

  return (
    <div className="flex flex-col gap-6">
      {/* Top action bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex flex-1 items-center gap-3 max-w-xl">
          <div className="relative flex-1">
            <FaSearch size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "var(--color-muted)" }} />
            <input
              type="text"
              placeholder={t("manage.projects.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="form-input pl-10"
            />
          </div>
          {featuredCount > 0 && (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap"
              style={{
                background: "rgba(245, 158, 11, 0.1)",
                borderColor: "rgba(245, 158, 11, 0.28)",
                color: "#f59e0b",
                fontFamily: "var(--font-mono)",
              }}
            >
              <FaStar size={11} />
              <span>{t("manage.projects.featuredCount", { count: featuredCount })}</span>
            </span>
          )}
        </div>

        <button
          onClick={() => openModal()}
          className="btn-primary flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-xs transition-all"
        >
          <FaPlus size={12} />
          <span>{t("manage.projects.addNew")}</span>
        </button>
      </div>

      {/* Projects Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <FaSpinner size={24} className="animate-spin" style={{ color: "var(--color-muted)" }} />
        </div>
      ) : filteredProjects.length === 0 ? (
        <div
          className="rounded-lg p-12 text-center border flex flex-col items-center justify-center gap-3"
          style={{ borderColor: "var(--color-border)", background: "var(--color-surface)" }}
        >
          <p className="text-sm" style={{ color: "var(--color-muted)" }}>
            {t("manage.projects.noProjects")}
          </p>
          <button
            onClick={() => openModal()}
            className="text-xs font-semibold hover:underline"
            style={{ color: "var(--color-text)" }}
          >
            {t("manage.projects.createFirst")}
          </button>
        </div>
      ) : (
        <>
        {orderError && (
          <div
            className="p-3 rounded-lg text-xs"
            style={{
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.2)",
              color: "#f87171",
            }}
          >
            {t("manage.projects.reorderFailed", { error: orderError })}
          </div>
        )}
        <p className="text-xs flex items-center gap-2" style={{ color: "var(--color-muted)" }}>
          <FaGripVertical size={10} />
          <span>
            {listIsUnfiltered
              ? t("manage.projects.dragHint")
              : t("manage.projects.dragDisabledHint")}
          </span>
          {reorderMutation.isPending && <FaSpinner size={10} className="animate-spin" />}
        </p>
        <DragDropProvider
          onDragEnd={(event) => {
            if (!dragEnabled) return;
            const next = move(orderedProjects, event);
            if (next === orderedProjects) return;
            setOrderedProjects(next);
            reorderMutation.mutate(next.map((p) => p.id));
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project, index) => {
              const catName = project.category?.name || project.category?.name_en || project.category?.name_ar || project.category?.slug;
              return (
                <SortableCard
                  key={project.id}
                  id={project.id}
                  index={index}
                  disabled={!dragEnabled}
                  className="group rounded-lg border overflow-hidden flex flex-col justify-between transition-all"
                  style={{ background: "var(--color-surface)", borderColor: "var(--color-border)" }}
                >
                  {({ handleRef }) => (
                    <>
                <div className="relative">
                  {/* Drag handle. Separate from the card body because the card
                      itself opens the editor — making the whole surface
                      draggable would hijack every click. */}
                  <button
                    ref={handleRef as any}
                    type="button"
                    disabled={!dragEnabled}
                    aria-label={t("manage.projects.dragHandle")}
                    title={dragEnabled ? t("manage.projects.dragHandle") : t("manage.projects.dragDisabled")}
                    className="absolute top-2 left-2 z-10 p-2 rounded-lg border"
                    style={{
                      background: "var(--color-surface)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-muted)",
                      cursor: dragEnabled ? "grab" : "not-allowed",
                      opacity: dragEnabled ? 1 : 0.4,
                      touchAction: "none",
                    }}
                  >
                    <FaGripVertical size={12} />
                  </button>
                  {/* Quick toggle for the homepage sticky-scroll showcase */}
                  <button
                    type="button"
                    onClick={() =>
                      featuredMutation.mutate({
                        id: project.id,
                        next: !project.is_featured,
                      })
                    }
                    disabled={featuredMutation.isPending}
                    aria-label={
                      project.is_featured
                        ? t("manage.projects.toggleFeaturedRemove")
                        : t("manage.projects.toggleFeaturedAdd")
                    }
                    title={
                      project.is_featured
                        ? t("manage.projects.toggleFeaturedRemove")
                        : t("manage.projects.toggleFeaturedAdd")
                    }
                    className="absolute top-2 right-2 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all"
                    style={
                      project.is_featured
                        ? {
                            background: "rgba(245, 158, 11, 0.92)",
                            borderColor: "rgba(245, 158, 11, 1)",
                            color: "#0a0a0a",
                          }
                        : {
                            background: "var(--color-surface)",
                            borderColor: "var(--color-border)",
                            color: "var(--color-muted)",
                          }
                    }
                  >
                    {project.is_featured ? <FaStar size={11} /> : <FaRegStar size={11} />}
                    {project.is_featured && <span>{t("manage.projects.featuredBadge")}</span>}
                  </button>

                  {/* Image Cover */}
                  <div
                    className="relative h-44 w-full overflow-hidden border-b"
                    style={{ background: "var(--color-surface-2)", borderColor: "var(--color-border)" }}
                  >
                    {project.image_url ? (
                      <img
                        src={project.image_url}
                        alt={project.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs font-mono" style={{ color: "var(--color-muted)" }}>
                        {t("manage.projects.noCover")}
                      </div>
                    )}

                    {catName && (
                      <span
                        className="absolute bottom-2.5 left-2.5 px-3 py-1 rounded-full text-[10px] font-bold font-mono border"
                        style={{
                          background: "var(--color-surface)",
                          borderColor: "var(--color-border)",
                          color: "var(--color-text)",
                        }}
                      >
                        {catName}
                      </span>
                    )}
                  </div>

                  {/* Content */}
                  <div className="p-5 flex flex-col gap-2">
                    <h3 className="font-bold text-base leading-snug" style={{ fontFamily: "var(--font-display)" }}>
                      {project.title}
                    </h3>
                    <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: "var(--color-muted)" }}>
                      {project.description}
                    </p>

                    {/* Technologies */}
                    {project.skills && project.skills.length > 0 && (
                      <div className="pt-2">
                        <SkillChips skills={project.skills} max={8} size={24} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div
                  className="p-4 flex items-center justify-between border-t mt-4"
                  style={{ borderColor: "var(--color-border)" }}
                >
                  <div className="flex items-center gap-2 text-xs">
                    {project.github_url && (
                      <a
                        href={project.github_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg border transition-colors"
                        style={{ borderColor: "var(--color-border)", color: "var(--color-muted)" }}
                        title="GitHub Repository"
                      >
                        <FaGithub size={14} />
                      </a>
                    )}
                    {project.live_url && (
                      <a
                        href={project.live_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg border transition-colors"
                        style={{ borderColor: "var(--color-border)", color: "var(--color-muted)" }}
                        title="Live Project"
                      >
                        <FaExternalLinkAlt size={12} />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openModal(project)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all"
                      style={{
                        borderColor: "var(--color-border)",
                        background: "var(--color-surface-2)",
                        color: "var(--color-text)",
                      }}
                    >
                      <FaEdit size={12} />
                      <span>{t("manage.projects.edit")}</span>
                    </button>
                    <button
                      onClick={() => setDeleteConfirmId(project.id)}
                      className="p-2 rounded-lg text-xs border transition-all"
                      style={{
                        borderColor: "rgba(239, 68, 68, 0.2)",
                        background: "rgba(239, 68, 68, 0.08)",
                        color: "#f87171",
                      }}
                      title="Delete Project"
                    >
                      <FaTrash size={12} />
                    </button>
                  </div>
                </div>
                    </>
                  )}
                </SortableCard>
              );
            })}
          </div>
        </DragDropProvider>
        </>
      )}

      {/* CREATE / EDIT MODAL */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-2xl rounded-lg p-6 my-8 flex flex-col gap-5 border shadow-sm max-h-[90vh] overflow-y-auto"
              style={{ background: "var(--color-surface)", borderColor: "var(--color-border)" }}
            >
              <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: "var(--color-border)" }}>
                <h3 className="font-bold text-lg" style={{ fontFamily: "var(--font-display)" }}>
                  {editingProject ? t("manage.projects.editTitle") : t("manage.projects.createTitle")}
                </h3>
                <button onClick={closeModal} className="p-2 rounded-lg text-xs" style={{ color: "var(--color-muted)" }}>
                  <FaTimes size={16} />
                </button>
              </div>

              {formError && (
                <div
                  className="p-3.5 rounded-lg text-xs"
                  style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "#f87171" }}
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                {/* Language Selector Tabs */}
                <div className="flex items-center gap-2 p-1 rounded-lg border" style={{ background: "var(--color-surface-2)", borderColor: "var(--color-border)" }}>
                  <button
                    type="button"
                    onClick={() => setActiveTab("en")}
                    className="flex-1 py-2 text-xs font-bold rounded-lg transition-all"
                    style={{
                      background: activeTab === "en" ? "var(--color-primary)" : "transparent",
                      color: activeTab === "en" ? "var(--color-bg)" : "var(--color-muted)",
                    }}
                  >
                    {t("manage.lang.en")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("ar")}
                    className="flex-1 py-2 text-xs font-bold rounded-lg transition-all"
                    style={{
                      background: activeTab === "ar" ? "var(--color-primary)" : "transparent",
                      color: activeTab === "ar" ? "var(--color-bg)" : "var(--color-muted)",
                    }}
                  >
                    {t("manage.lang.ar")}
                  </button>
                </div>

                {activeTab === "en" ? (
                  <div className="flex flex-col gap-4">
                    <div>
                      <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                        {t("manage.projects.titleEn")} *
                      </label>
                      <input
                        type="text"
                        value={titleEn}
                        onChange={(e) => setTitleEn(e.target.value)}
                        placeholder="e.g. E-Commerce Platform"
                        className="form-input"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                        {t("manage.projects.descEn")}
                      </label>
                      <textarea
                        rows={3}
                        value={descEn}
                        onChange={(e) => setDescEn(e.target.value)}
                        placeholder="Describe features, tech stack, and achievements..."
                        className="form-input"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4" dir="rtl">
                    <div>
                      <label className="text-xs font-medium mb-1 block text-right" style={{ color: "var(--color-muted)" }}>
                        {t("manage.projects.titleAr")} *
                      </label>
                      <input
                        type="text"
                        value={titleAr}
                        onChange={(e) => setTitleAr(e.target.value)}
                        placeholder="مثال: منصة التجارة الإلكترونية"
                        className="form-input text-right"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium mb-1 block text-right" style={{ color: "var(--color-muted)" }}>
                        {t("manage.projects.descAr")}
                      </label>
                      <textarea
                        rows={3}
                        value={descAr}
                        onChange={(e) => setDescAr(e.target.value)}
                        placeholder="اشرح المميزات والتقنيات المستخدمة..."
                        className="form-input text-right"
                      />
                    </div>
                  </div>
                )}

                {/* Image & Links Section */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.coverImage")}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="https://... or upload an image"
                        className="form-input flex-1"
                      />
                      <label className="cursor-pointer flex items-center gap-2 px-4 py-3 rounded-lg text-xs font-semibold border transition-all" style={{ background: "var(--color-surface-2)", borderColor: "var(--color-border)", color: "var(--color-text)" }}>
                        {uploadingImage ? (
                          <FaSpinner size={12} className="animate-spin" />
                        ) : (
                          <FaUpload size={12} />
                        )}
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          disabled={uploadingImage}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {imageUrl && (
                      <div className="mt-2 h-20 w-36 rounded-lg overflow-hidden border bg-black/20" style={{ borderColor: "var(--color-border)" }}>
                        <img src={imageUrl} alt="Preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.githubUrl")}
                    </label>
                    <input
                      type="url"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/..."
                      className="form-input"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.liveUrl")}
                    </label>
                    <input
                      type="url"
                      value={liveUrl}
                      onChange={(e) => setLiveUrl(e.target.value)}
                      placeholder="https://..."
                      className="form-input"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.slug")}
                    </label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlug(e.target.value);
                        setSlugTouched(true);
                      }}
                      placeholder={slugify(titleEn || titleAr) || "my-project"}
                      className="form-input"
                      dir="ltr"
                    />
                    <p className="text-[11px] mt-1" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.slugHint")}
                    </p>
                  </div>
                </div>

                {/* Mainstream Sticky-Scroll Showcase Flag & Options */}
                <div
                  className="p-4 rounded-lg border flex flex-col gap-4"
                  style={{
                    background: "var(--color-surface-2)",
                    borderColor: isFeatured ? "rgba(245, 158, 11, 0.45)" : "var(--color-border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: "var(--color-text)" }}>
                        <FaStar size={11} style={{ color: isFeatured ? "#f59e0b" : "var(--color-muted)" }} />
                        <span>{t("manage.projects.featuredSection")}</span>
                      </span>
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--color-muted)" }}>
                        {t("manage.projects.featuredHint")}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      dir="ltr"
                      aria-checked={isFeatured}
                      onClick={() => setIsFeatured((v) => !v)}
                      className="relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full border transition-colors"
                      style={{
                        background: isFeatured ? "#f59e0b" : "var(--color-surface)",
                        borderColor: isFeatured ? "#f59e0b" : "var(--color-border)",
                      }}
                    >
                      <span
                        className="inline-block h-4 w-4 rounded-full transition-transform"
                        style={{
                          background: isFeatured ? "#0a0a0a" : "var(--color-muted)",
                          transform: isFeatured ? "translateX(22px)" : "translateX(3px)",
                        }}
                      />
                    </button>
                  </div>

                  {isFeatured && (
                    <div className="flex flex-col gap-4 pt-3 border-t" style={{ borderColor: "var(--color-border)" }}>
                      {/* Dedicated Showcase Image */}
                      <div>
                        <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                          {t("manage.projects.showcaseImage")}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={showcaseImageUrl}
                            onChange={(e) => setShowcaseImageUrl(e.target.value)}
                            placeholder="https://... (optional mockup image)"
                            className="form-input flex-1"
                          />
                          <label
                            className="cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border transition-all"
                            style={{
                              background: "var(--color-surface)",
                              borderColor: "var(--color-border)",
                              color: "var(--color-text)",
                            }}
                          >
                            {uploadingShowcase ? (
                              <FaSpinner size={12} className="animate-spin" />
                            ) : (
                              <FaUpload size={12} />
                            )}
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleShowcaseUpload}
                              disabled={uploadingShowcase}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <p className="text-[11px] mt-1" style={{ color: "var(--color-muted)" }}>
                          {t("manage.projects.showcaseImageHint")}
                        </p>
                        {(showcaseImageUrl || imageUrl) && (
                          <div
                            className="mt-2 h-24 w-44 rounded-lg overflow-hidden border flex items-center justify-center p-1"
                            style={{
                              borderColor: "var(--color-border)",
                              background: showcaseColor || "var(--color-surface)",
                            }}
                          >
                            <img
                              src={showcaseImageUrl || imageUrl}
                              alt="Showcase Preview"
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                        )}
                      </div>

                      {/* Showcase Card Accent Color */}
                      <div>
                        <label className="text-xs font-medium mb-1.5 block" style={{ color: "var(--color-muted)" }}>
                          {t("manage.projects.showcaseColor")}
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowcaseColor("")}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all"
                            style={{
                              background: !showcaseColor ? "var(--color-primary)" : "var(--color-surface)",
                              color: !showcaseColor ? "var(--color-bg)" : "var(--color-muted)",
                              borderColor: !showcaseColor ? "var(--color-primary)" : "var(--color-border)",
                            }}
                          >
                            {t("manage.projects.showcaseColorAuto")}
                          </button>

                          {SHOWCASE_PRESET_COLORS.map((hex) => {
                            const selected = showcaseColor.toLowerCase() === hex.toLowerCase();
                            return (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => setShowcaseColor(hex)}
                                title={hex}
                                className="w-6 h-6 rounded-full border-2 transition-transform"
                                style={{
                                  background: hex,
                                  borderColor: selected ? "#ffffff" : "transparent",
                                  boxShadow: selected ? "0 0 0 2px var(--color-primary)" : "none",
                                  transform: selected ? "scale(1.1)" : undefined,
                                }}
                              />
                            );
                          })}

                          <label
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer"
                            style={{
                              background: "var(--color-surface)",
                              borderColor: "var(--color-border)",
                              color: "var(--color-muted)",
                            }}
                          >
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(showcaseColor) ? showcaseColor : "#0F9D7A"}
                              onChange={(e) => setShowcaseColor(e.target.value)}
                              className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
                            />
                            <span>{showcaseColor || "#Auto"}</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Associated Experience — optional by design: personal
                    projects leave this unset. */}
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--color-muted)" }}>
                    {t("manage.projects.experience")}
                  </label>
                  <select
                    value={experienceId}
                    onChange={(e) => setExperienceId(e.target.value)}
                    className="form-input"
                  >
                    <option value="">{t("manage.projects.noExperience")}</option>
                    {experiences.map((exp) => (
                      <option key={exp.id} value={exp.id}>
                        {exp.company_name} — {exp.role_en || exp.role_ar || exp.role}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] mt-1" style={{ color: "var(--color-muted)" }}>
                    {t("manage.projects.experienceHint")}
                  </p>
                </div>

                {/* Category Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.category")}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddCat(!showAddCat)}
                      className="text-[11px] font-semibold hover:underline"
                      style={{ color: "var(--color-text)" }}
                    >
                      {showAddCat ? "Cancel" : "+ New Category"}
                    </button>
                  </div>

                  {showAddCat ? (
                    <div className="p-3 rounded-lg border flex flex-col gap-2" style={{ background: "var(--color-surface-2)", borderColor: "var(--color-border)" }}>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Name (EN)"
                          value={newCatEn}
                          onChange={(e) => setNewCatEn(e.target.value)}
                          className="form-input text-xs"
                        />
                        <input
                          type="text"
                          placeholder="الاسم (عربي)"
                          value={newCatAr}
                          onChange={(e) => setNewCatAr(e.target.value)}
                          className="form-input text-xs text-right"
                          dir="rtl"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (newCatEn.trim()) {
                            categoryMutation.mutate({
                              en: newCatEn.trim(),
                              ar: newCatAr.trim() || newCatEn.trim(),
                            });
                          }
                        }}
                        disabled={categoryMutation.isPending}
                        className="btn-primary self-end px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        {categoryMutation.isPending ? "Creating..." : "Save Category"}
                      </button>
                    </div>
                  ) : (
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="form-input"
                    >
                      <option value="">No Category</option>
                      {categories.map((cat: any) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name || cat.name_en || cat.name_ar || cat.slug}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Technologies — the list is managed under the Skills tab;
                    this only picks from it. */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.skills")}
                    </label>
                    <span className="text-[11px]" style={{ color: "var(--color-muted)" }}>
                      {t("manage.projects.skillsSelected", { count: selectedSkillIds.length })}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={skillFilter}
                    onChange={(e) => setSkillFilter(e.target.value)}
                    placeholder={t("manage.projects.skillsFilter")}
                    className="form-input text-xs mb-2"
                  />

                  <div
                    className="flex flex-wrap gap-2 max-h-44 overflow-y-auto p-3 rounded-lg border"
                    style={{ background: "var(--color-surface-2)", borderColor: "var(--color-border)" }}
                  >
                    {skills
                      .filter((sk) =>
                        sk.name.toLowerCase().includes(skillFilter.trim().toLowerCase()),
                      )
                      // Selected first, so a long list never hides the current choices.
                      .sort((a, b) => {
                        const sa = selectedSkillIds.includes(a.id) ? 0 : 1;
                        const sb = selectedSkillIds.includes(b.id) ? 0 : 1;
                        return sa - sb || a.name.localeCompare(b.name);
                      })
                      .map((sk) => {
                        const isSelected = selectedSkillIds.includes(sk.id);
                        return (
                          <button
                            type="button"
                            key={sk.id}
                            onClick={() =>
                              setSelectedSkillIds((prev) =>
                                isSelected ? prev.filter((id) => id !== sk.id) : [...prev, sk.id],
                              )
                            }
                            className="flex items-center gap-1.5 pl-2 pr-3 py-1.5 rounded-lg text-xs border transition-all"
                            style={{
                              background: isSelected ? "var(--color-primary)" : "var(--color-surface)",
                              color: isSelected ? "var(--color-bg)" : "var(--color-muted)",
                              borderColor: isSelected ? "var(--color-primary)" : "var(--color-border)",
                            }}
                          >
                            {isSelected ? <FaCheck size={10} /> : <SkillIcon skill={sk} size={14} />}
                            <span>{sk.name}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Submit Actions */}
                <div className="flex items-center justify-end gap-3 border-t pt-4 mt-2" style={{ borderColor: "var(--color-border)" }}>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2.5 rounded-lg text-xs font-semibold"
                    style={{ color: "var(--color-muted)" }}
                  >
                    {t("manage.projects.cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    className="btn-primary flex items-center gap-2 px-6 py-2.5 rounded-lg text-xs font-semibold"
                  >
                    {(createMutation.isPending || updateMutation.isPending) && (
                      <FaSpinner size={12} className="animate-spin" />
                    )}
                    <span>{editingProject ? t("manage.projects.update") : t("manage.projects.save")}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-lg p-6 flex flex-col gap-4 border shadow-sm"
              style={{ background: "var(--color-surface)", borderColor: "var(--color-border)" }}
            >
              <h3 className="font-bold text-lg text-rose-400">
                {t("manage.projects.deleteTitle")}
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: "var(--color-muted)" }}>
                {t("manage.projects.deleteMessage")}
              </p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setDeleteConfirmId(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold"
                  style={{ color: "var(--color-muted)" }}
                >
                  {t("manage.projects.cancel")}
                </button>
                <button
                  onClick={() => deleteMutation.mutate(deleteConfirmId)}
                  disabled={deleteMutation.isPending}
                  className="flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold"
                  style={{ background: "#dc2626", color: "#ffffff" }}
                >
                  {deleteMutation.isPending && <FaSpinner size={12} className="animate-spin" />}
                  <span>{t("manage.projects.delete")}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
