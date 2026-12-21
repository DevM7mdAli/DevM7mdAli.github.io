import type { StackModel } from "../model";

/**
 * Where everything sits in the stack, as plain numbers. Pure and three-free,
 * so the DOM side (runtime, overlay structure) can use it without pulling
 * three.js into the eagerly loaded chunk.
 *
 * World units: y up, layers stacked around y = 0, the commit spine on the
 * y axis. Every layer is a ring of radius RING_R; its tools sit inside it.
 */

export const LAYER_GAP = 1.25;
export const RING_R = 3.0;
export const INNER_R = 1.2;
/** Extra twist per layer, so the threads lean instead of dropping straight. */
const LAYER_TWIST = 1.15;

export type NodeLayout = {
  id: string;
  /** Index into `StackLayout.nodes`. */
  index: number;
  layer: number;
  name: string;
  /** Rest position. */
  x: number;
  y: number;
  z: number;
  /** Shipped projects using the tool. */
  uses: number;
  /** sqrt(uses / maxUses): 0..1, what sizes and label weights follow. */
  weight: number;
  /** Commit-dot diameter in world units at rest. */
  size: number;
};

export type ThreadLayout = {
  projectId: string;
  /** Node indices, top layer first. */
  nodes: number[];
  /** Identity of the path: a rebuilt model with the same path reuses the mesh. */
  signature: string;
  featured: boolean;
  /** Distinct layers the thread crosses. */
  layers: number;
};

export type StackLayout = {
  layerCount: number;
  layerY: number[];
  nodes: NodeLayout[];
  nodeById: Map<string, number>;
  threads: ThreadLayout[];
  threadByProject: Map<string, number>;
  /** Project ids in idle-tour order: featured first, then the widest. */
  tour: string[];
  /** Layer/tool identity: equal strings mean node and ring geometry can stay. */
  structure: string;
};

export const layerYFor = (i: number, count: number) =>
  ((count - 1) / 2 - i) * LAYER_GAP;

/** Rings of radii for a layer with n tools: one ring, then two, then three. */
function radiusFor(k: number, n: number) {
  if (n <= 6) return 2.2;
  if (n <= 12) return k % 2 ? 1.75 : 2.5;
  return [2.6, 2.05, 1.5][k % 3];
}

/** Commit-dot diameter: tools with no shipped project are small and dim. */
export function nodeSize(weight: number, uses: number) {
  return uses > 0 ? 0.17 + 0.26 * weight : 0.11;
}

const TOUR_MAX = 10;

export function buildLayout(model: StackModel): StackLayout {
  const layerCount = model.layers.length;
  const layerY = model.layers.map((_, i) => layerYFor(i, layerCount));
  const nodes: NodeLayout[] = [];
  const nodeById = new Map<string, number>();
  const maxUses = Math.max(1, model.maxUses);

  model.layers.forEach((layer, i) => {
    const n = layer.tools.length;
    layer.tools.forEach((tool, k) => {
      const a = i * LAYER_TWIST + (k / Math.max(1, n)) * Math.PI * 2;
      const r = radiusFor(k, n);
      const uses = tool.projects.length;
      const weight = Math.sqrt(uses / maxUses);
      const node: NodeLayout = {
        id: tool.id,
        index: nodes.length,
        layer: i,
        name: tool.name,
        x: Math.cos(a) * r,
        y: layerY[i],
        z: Math.sin(a) * r,
        uses,
        weight,
        size: nodeSize(weight, uses),
      };
      nodeById.set(tool.id, node.index);
      nodes.push(node);
    });
  });

  const threads: ThreadLayout[] = [];
  const threadByProject = new Map<string, number>();
  for (const th of model.threads) {
    const idx = th.toolIds
      .map((id) => nodeById.get(id))
      .filter((v): v is number => v !== undefined);
    if (idx.length < 2) continue;
    const layers = new Set(idx.map((j) => nodes[j].layer)).size;
    threadByProject.set(th.project.id, threads.length);
    threads.push({
      projectId: th.project.id,
      nodes: idx,
      signature: idx.map((j) => nodes[j].id).join(","),
      featured: th.project.featured,
      layers,
    });
  }

  // Idle tour: featured projects first, then the ones crossing the most
  // layers (the most telling threads), then the most tools. Stable otherwise.
  const tour = threads
    .map((t, order) => ({ t, order }))
    .sort(
      (a, b) =>
        Number(b.t.featured) - Number(a.t.featured) ||
        b.t.layers - a.t.layers ||
        b.t.nodes.length - a.t.nodes.length ||
        a.order - b.order,
    )
    .slice(0, TOUR_MAX)
    .map(({ t }) => t.projectId);

  const structure = model.layers
    .map((l) => l.tools.map((t) => t.id).join(","))
    .join("|");

  return {
    layerCount,
    layerY,
    nodes,
    nodeById,
    threads,
    threadByProject,
    tour,
    structure,
  };
}
