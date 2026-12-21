import type { Project, Skill } from "../../../lib/supabase";
import type { LabelledSkillRow } from "../../../hooks/useSkills";

/**
 * The Skills section's single source of truth: the stack as layers of tools,
 * and every shipped project as a thread through the tools it was built with.
 *
 * Both renderings read this and nothing else: the 3D scene (StackScene) and
 * the typographic index (StackIndex, for reduced motion / no WebGL). So a
 * count, an order or a project list can never disagree between the two.
 *
 * Pure and synchronous: no React, no three.js.
 */

export type StackProjectRef = {
  id: string;
  slug: string;
  title: string;
  featured: boolean;
};

export type StackTool = {
  /** The skill id (DB uuid, or "static-N" while the bundled list is showing). */
  id: string;
  name: string;
  skill: Skill;
  /** Index into `StackModel.layers`. */
  layer: number;
  /** Position within its layer (0 = first in the layer's sort order). */
  order: number;
  /** Shipped projects that use this tool, in project sort order. */
  projects: StackProjectRef[];
};

export type StackLayer = {
  slug: string;
  /** Already localized. */
  label: string;
  index: number;
  tools: StackTool[];
  /** Sum of `projects.length` over the layer's tools. */
  uses: number;
};

export type StackThread = {
  project: StackProjectRef;
  /** Tool ids the thread passes through: top layer first, then layer order. */
  toolIds: string[];
};

export type StackModel = {
  layers: StackLayer[];
  /** Every tool by id. */
  tools: Map<string, StackTool>;
  /** One per project that touches two or more tools; single-tool projects
   *  still count on their tool but have nothing to connect. */
  threads: StackThread[];
  /** Highest `projects.length` of any tool, for normalizing sizes (min 1). */
  maxUses: number;
};

const norm = (s: string) => s.trim().toLowerCase();

export function buildStackModel(rows: LabelledSkillRow[], projects: Project[]): StackModel {
  const tools = new Map<string, StackTool>();
  const byName = new Map<string, StackTool>();

  const layers: StackLayer[] = rows.map((row, index) => {
    const layerTools = row.skills.map((skill, order) => {
      const tool: StackTool = { id: skill.id, name: skill.name, skill, layer: index, order, projects: [] };
      tools.set(tool.id, tool);
      byName.set(norm(tool.name), tool);
      return tool;
    });
    return { slug: row.group.slug, label: row.label, index, tools: layerTools, uses: 0 };
  });

  const threads: StackThread[] = [];
  for (const p of projects) {
    const ref: StackProjectRef = { id: p.id, slug: p.slug, title: p.title, featured: Boolean(p.is_featured) };
    // Match by id first; by name as a fallback, so threads still resolve while
    // the bundled skill list (static ids) is on screen.
    const hit = new Map<string, StackTool>();
    for (const s of p.skills ?? []) {
      const tool = tools.get(s.id) ?? byName.get(norm(s.name));
      if (tool) hit.set(tool.id, tool);
    }
    if (hit.size === 0) continue;
    const ordered = [...hit.values()].sort((a, b) => a.layer - b.layer || a.order - b.order);
    for (const tool of ordered) tool.projects.push(ref);
    if (ordered.length >= 2) threads.push({ project: ref, toolIds: ordered.map((t) => t.id) });
  }

  let maxUses = 1;
  for (const layer of layers) {
    layer.uses = layer.tools.reduce((sum, t) => sum + t.projects.length, 0);
    for (const t of layer.tools) maxUses = Math.max(maxUses, t.projects.length);
  }

  return { layers, tools, threads, maxUses };
}
