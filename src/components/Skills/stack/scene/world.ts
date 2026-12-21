import * as THREE from "three";
import {
  INNER_R,
  LAYER_GAP,
  RING_R,
  type StackLayout,
  type ThreadLayout,
} from "./layout";
import {
  INTRO,
  easeOut3,
  layerActivity,
  layerIntro,
  nodeIntro,
  threadsStart,
} from "./camera";
import type { StackRuntime } from "./runtime";
import {
  createDiscMaterial,
  createFloorMaterial,
  createFogUniforms,
  createLineMaterial,
  createNodeCoreMaterial,
  createNodeHaloMaterial,
  createSpineMaterial,
  createThreadMaterial,
  lin,
  type FogUniforms,
  type LineUniforms,
  type ThreadUniforms,
} from "./materials";

/** Commit-dot quad half-size per unit of node diameter (see DISC in materials). */
const QUAD_PER_SIZE = 0.3125 / 0.22;
const TICKS = 48;
const FLOOR_BELOW = 3.2;
const THREAD_RADIUS = 0.012;

type LayerParts = {
  group: THREE.Group;
  ring: LineUniforms;
  inner: LineUniforms;
  ticks: LineUniforms;
  disc: { uAlpha: { value: number } };
  materials: THREE.Material[];
};

type ThreadParts = {
  layout: ThreadLayout;
  mesh: THREE.Mesh;
  geometry: THREE.TubeGeometry;
  material: THREE.ShaderMaterial;
  uniforms: ThreadUniforms;
  /** Order in the intro's draw stagger. */
  order: number;
  /** rt.time when it arrived after the intro had started, else -Infinity. */
  bornAt: number;
  on: number;
};

const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

/**
 * The stack in three.js: rings per layer, the spine, the floor grid, the
 * commit dots (one instanced draw for cores, one for halos) and one tube per
 * project thread. Plain three, so React never reconciles per-frame state and
 * disposal is one explicit call.
 *
 * `sync(layout)` patches it when the model changes (threads arriving, a
 * locale switch) without touching the canvas: rings and nodes are rebuilt
 * only if the layer/tool structure changed, threads are diffed by path.
 */
export class StackWorld {
  readonly group = new THREE.Group();
  readonly fog: FogUniforms = createFogUniforms();
  private readonly time = { value: 0 };
  private readonly nodeHot = { value: 4 };
  private readonly threadHot = { value: 2.2 };

  // Shared geometry, made once.
  private readonly ringGeo: THREE.BufferGeometry;
  private readonly innerGeo: THREE.BufferGeometry;
  private readonly tickGeo: THREE.BufferGeometry;
  private readonly discGeo: THREE.CircleGeometry;
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);

  private readonly floorMesh: THREE.Mesh;
  private readonly floorUniforms: { uAlpha: { value: number } };
  private readonly floorMat: THREE.ShaderMaterial;
  private readonly floorGeo: THREE.PlaneGeometry;
  private spineMesh: THREE.Mesh | null = null;
  private readonly spineMat: THREE.ShaderMaterial;
  private readonly spineUniforms: { uAlpha: { value: number } };

  private layers: LayerParts[] = [];
  private structure = "";
  private layout: StackLayout | null = null;

  // Nodes.
  private nodeGeo: THREE.InstancedBufferGeometry | null = null;
  private aPos: THREE.InstancedBufferAttribute | null = null;
  private aState: THREE.InstancedBufferAttribute | null = null;
  private aStyle: THREE.InstancedBufferAttribute | null = null;
  private readonly coreMat: THREE.ShaderMaterial;
  private readonly haloMat: THREE.ShaderMaterial;
  private coreMesh: THREE.Mesh | null = null;
  private haloMesh: THREE.Mesh | null = null;
  /** Current diameter per node id, eased toward the layout's on model change. */
  private sizes = new Map<string, number>();

  // Per-frame node state, read by the overlay.
  nodePos = new Float32Array(0);
  nodeK = new Float32Array(0);
  nodeAct = new Float32Array(0);
  nodeGlow = new Float32Array(0);
  nodeFront = new Float32Array(0);
  layerK: number[] = [];
  layerAct: number[] = [];
  /** Current y of each layer (falls into place in the intro). */
  layerYNow: number[] = [];

  private threads = new Map<string, ThreadParts>();
  private readonly camDir = new THREE.Vector2();

  constructor(private readonly lowPower: boolean) {
    const circle = (r: number, n: number) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      return new THREE.BufferGeometry().setFromPoints(pts);
    };
    this.ringGeo = circle(RING_R, 160);
    this.innerGeo = circle(INNER_R, 96);
    const ticks: THREE.Vector3[] = [];
    for (let k = 0; k < TICKS; k++) {
      const a = (k / TICKS) * Math.PI * 2;
      const l = k % 4 ? 0.06 : 0.16;
      ticks.push(
        new THREE.Vector3(Math.cos(a) * RING_R, 0, Math.sin(a) * RING_R),
        new THREE.Vector3(
          Math.cos(a) * (RING_R + l),
          0,
          Math.sin(a) * (RING_R + l),
        ),
      );
    }
    this.tickGeo = new THREE.BufferGeometry().setFromPoints(ticks);
    this.discGeo = new THREE.CircleGeometry(RING_R, 72);
    this.discGeo.rotateX(-Math.PI / 2);

    const floor = createFloorMaterial(this.fog);
    this.floorMat = floor.material;
    this.floorUniforms = floor.uniforms;
    this.floorGeo = new THREE.PlaneGeometry(60, 60);
    this.floorGeo.rotateX(-Math.PI / 2);
    this.floorMesh = new THREE.Mesh(this.floorGeo, this.floorMat);
    this.floorMesh.renderOrder = -2;
    this.floorMesh.frustumCulled = false;
    this.group.add(this.floorMesh);

    const spine = createSpineMaterial(this.fog, this.time);
    this.spineMat = spine.material;
    this.spineUniforms = spine.uniforms;

    this.coreMat = createNodeCoreMaterial(this.fog, this.nodeHot);
    this.haloMat = createNodeHaloMaterial(this.fog);
  }

  /** With bloom, lit cores and packets are overdriven past 1; without, kept just under it. */
  setBloom(bloom: boolean) {
    this.nodeHot.value = bloom ? 3.5 : 2.9;
    this.threadHot.value = bloom ? 2.2 : 0.45;
  }

  // ── Building ─────────────────────────────────────────────────────────

  sync(layout: StackLayout, rt: StackRuntime) {
    if (layout === this.layout) return;
    const prevGlow = this.nodeGlowById;
    this.layout = layout;
    if (
      layout.structure !== this.structure ||
      this.layers.length !== layout.layerCount
    ) {
      this.structure = layout.structure;
      this.buildLayers(layout);
      this.buildNodes(layout, prevGlow);
    } else {
      // Same tools: only the usage-driven sizes and styles change.
      this.writeStyles(layout);
    }
    this.syncThreads(layout, rt);
  }

  private buildLayers(layout: StackLayout) {
    for (const l of this.layers) {
      this.group.remove(l.group);
      for (const m of l.materials) m.dispose();
    }
    this.layers = layout.layerY.map((y) => {
      const group = new THREE.Group();
      group.position.y = y;
      const white = new THREE.Color(1, 1, 1);
      const ring = createLineMaterial(this.fog, white);
      const inner = createLineMaterial(this.fog, white);
      const ticks = createLineMaterial(this.fog, white);
      const disc = createDiscMaterial(this.fog);
      const add = (o: THREE.Object3D, order: number) => {
        o.renderOrder = order;
        group.add(o);
      };
      add(new THREE.Mesh(this.discGeo, disc.material), -1);
      add(new THREE.LineLoop(this.ringGeo, ring.material), 1);
      add(new THREE.LineLoop(this.innerGeo, inner.material), 1);
      add(new THREE.LineSegments(this.tickGeo, ticks.material), 1);
      this.group.add(group);
      return {
        group,
        ring: ring.uniforms,
        inner: inner.uniforms,
        ticks: ticks.uniforms,
        disc: disc.uniforms,
        materials: [
          ring.material,
          inner.material,
          ticks.material,
          disc.material,
        ],
      };
    });
    this.layerK = layout.layerY.map(() => 0);
    this.layerAct = layout.layerY.map(() => 0);
    this.layerYNow = layout.layerY.slice();

    // Spine: from above the top layer to below the bottom one.
    if (this.spineMesh) {
      this.group.remove(this.spineMesh);
      this.spineMesh.geometry.dispose();
    }
    const top = layout.layerY[0] ?? 0;
    const bottom = layout.layerY[layout.layerY.length - 1] ?? 0;
    const length = top - bottom + 3.2;
    const spineGeo = new THREE.CylinderGeometry(
      0.008,
      0.008,
      length,
      6,
      1,
      true,
    );
    this.spineMesh = new THREE.Mesh(spineGeo, this.spineMat);
    this.spineMesh.position.y = (top + bottom) / 2;
    this.spineMesh.renderOrder = 1;
    this.group.add(this.spineMesh);
    this.floorMesh.position.y =
      bottom - FLOOR_BELOW - (layout.layerCount > 1 ? 0 : LAYER_GAP);
  }

  private buildNodes(layout: StackLayout, prevGlow: Map<string, number>) {
    if (this.coreMesh) this.group.remove(this.coreMesh);
    if (this.haloMesh) this.group.remove(this.haloMesh);
    this.nodeGeo?.dispose();

    const n = layout.nodes.length;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = this.quadGeo.index;
    geo.setAttribute("position", this.quadGeo.getAttribute("position"));
    geo.setAttribute("uv", this.quadGeo.getAttribute("uv"));
    this.aPos = new THREE.InstancedBufferAttribute(
      new Float32Array(n * 3),
      3,
    ).setUsage(THREE.DynamicDrawUsage);
    this.aState = new THREE.InstancedBufferAttribute(
      new Float32Array(n * 4),
      4,
    ).setUsage(THREE.DynamicDrawUsage);
    this.aStyle = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    geo.setAttribute("aPos", this.aPos);
    geo.setAttribute("aState", this.aState);
    geo.setAttribute("aStyle", this.aStyle);
    geo.instanceCount = n;
    this.nodeGeo = geo;

    this.coreMesh = new THREE.Mesh(geo, this.coreMat);
    this.coreMesh.renderOrder = 0;
    this.coreMesh.frustumCulled = false;
    this.haloMesh = new THREE.Mesh(geo, this.haloMat);
    this.haloMesh.renderOrder = 3;
    this.haloMesh.frustumCulled = false;
    this.group.add(this.coreMesh, this.haloMesh);

    this.nodePos = new Float32Array(n * 3);
    this.nodeK = new Float32Array(n);
    this.nodeAct = new Float32Array(n);
    this.nodeGlow = new Float32Array(n);
    this.nodeFront = new Float32Array(n);
    layout.nodes.forEach((node, i) => {
      // Glow carries over where the tool survives the rebuild.
      this.nodeGlow[i] = prevGlow.get(node.id) ?? 0;
      if (!this.sizes.has(node.id)) this.sizes.set(node.id, node.size);
    });
    this.writeStyles(layout);
  }

  private get nodeGlowById() {
    const out = new Map<string, number>();
    const nodes = this.layout?.nodes ?? [];
    for (let i = 0; i < Math.min(nodes.length, this.nodeGlow.length); i++)
      out.set(nodes[i].id, this.nodeGlow[i]);
    return out;
  }

  private writeStyles(layout: StackLayout) {
    if (!this.aStyle) return;
    layout.nodes.forEach((node, i) => {
      this.aStyle!.setX(i, node.uses > 0 ? 1 : 0.55);
    });
    this.aStyle.needsUpdate = true;
  }

  private syncThreads(layout: StackLayout, rt: StackRuntime) {
    const keep = new Map<string, ThreadParts>();
    const tourRank = new Map(layout.tour.map((id, i) => [id, i]));
    layout.threads.forEach((t, i) => {
      const old = this.threads.get(t.projectId);
      const order = tourRank.get(t.projectId) ?? layout.tour.length + i;
      if (old && old.layout.signature === t.signature) {
        old.layout = t;
        old.order = order;
        keep.set(t.projectId, old);
        this.threads.delete(t.projectId);
        return;
      }
      keep.set(
        t.projectId,
        this.buildThread(
          t,
          layout,
          order,
          rt.introAt >= 0 ? rt.time : Number.NEGATIVE_INFINITY,
        ),
      );
    });
    for (const t of this.threads.values()) this.disposeThread(t);
    this.threads = keep;
  }

  private buildThread(
    t: ThreadLayout,
    layout: StackLayout,
    order: number,
    bornAt: number,
  ): ThreadParts {
    const pts = t.nodes.map((j) => {
      const n = layout.nodes[j];
      return new THREE.Vector3(n.x, n.y, n.z);
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
    const perPoint = this.lowPower ? 22 : 40;
    const geometry = new THREE.TubeGeometry(
      curve,
      perPoint * pts.length,
      THREAD_RADIUS,
      this.lowPower ? 4 : 6,
      false,
    );
    const phase = (order * 0.37) % 1;
    const { material, uniforms } = createThreadMaterial(
      this.fog,
      this.time,
      this.threadHot,
      phase,
    );
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return {
      layout: t,
      mesh,
      geometry,
      material,
      uniforms,
      order,
      bornAt,
      on: 0,
    };
  }

  private disposeThread(t: ThreadParts) {
    this.group.remove(t.mesh);
    t.geometry.dispose();
    t.material.dispose();
  }

  // ── Frame ────────────────────────────────────────────────────────────

  update(
    rt: StackRuntime,
    camera: THREE.PerspectiveCamera,
    cameraDistance: number,
    dt: number,
  ) {
    const layout = this.layout;
    if (!layout || !this.aPos || !this.aState) return;
    this.time.value = rt.time;
    const it = rt.introTime;
    const playing = it >= 0;
    const hc = rt.highContrast ? 1.6 : 1;
    const focus = rt.focus;
    const spot = rt.spot;
    const selected = rt.selectedId;

    this.fog.uFogNear.value = cameraDistance - 2.5;
    this.camDir.set(camera.position.x, camera.position.z).normalize();
    const cx = this.camDir.x;
    const cz = this.camDir.y;

    // Layers fall and grow into place, then the active one lifts.
    for (let i = 0; i < this.layers.length; i++) {
      const L = this.layers[i];
      const k = playing ? layerIntro(it, i) : 0;
      const act = layerActivity(focus, i);
      this.layerK[i] = k;
      this.layerAct[i] = act;
      const y = layout.layerY[i] - (1 - k) * INTRO.layerDrop;
      this.layerYNow[i] = y;
      L.group.position.y = y;
      L.group.scale.setScalar(0.4 + 0.6 * k);
      L.group.visible = k > 0.001;
      L.ring.uAlpha.value = lin(k * Math.min(1, (0.12 + 0.42 * act) * hc));
      L.ticks.uAlpha.value = lin(k * Math.min(1, (0.06 + 0.3 * act) * hc));
      L.inner.uAlpha.value = lin(k * 0.09 * act * hc);
      L.disc.uAlpha.value = lin(k * 0.045 * act);
    }
    this.spineUniforms.uAlpha.value = playing ? easeOut3(it / 1.5) : 0;
    this.floorUniforms.uAlpha.value = playing ? easeOut3(it / 2.2) : 0;

    // Nodes.
    const pos = this.aPos.array as Float32Array;
    const state = this.aState.array as Float32Array;
    for (let i = 0; i < layout.nodes.length; i++) {
      const node = layout.nodes[i];
      const kL = this.layerK[node.layer] ?? 0;
      const k = playing ? Math.max(0, nodeIntro(it, node.layer)) : 0;
      const sc = 0.4 + 0.6 * kL;
      const x = node.x * sc;
      const z = node.z * sc;
      const y = this.layerYNow[node.layer] ?? node.y;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      this.nodePos[i * 3] = x;
      this.nodePos[i * 3 + 1] = y;
      this.nodePos[i * 3 + 2] = z;

      let lit = node.id === selected;
      if (!lit && spot.size) {
        const tool = rt.model.tools.get(node.id);
        if (tool) {
          for (const p of tool.projects) {
            if (spot.has(p.id)) {
              lit = true;
              break;
            }
          }
        }
      }
      const glow = damp(this.nodeGlow[i], lit ? 1 : 0, 6, dt);
      this.nodeGlow[i] = glow;
      const act = this.layerAct[node.layer] ?? 0.28;
      this.nodeAct[i] = act;
      this.nodeK[i] = k;
      const r = Math.hypot(node.x, node.z) || 1;
      const front = 0.5 + 0.5 * ((node.x * cx + node.z * cz) / r);
      this.nodeFront[i] = front;
      const vis = Math.max(act, glow);

      const target = node.size;
      const size = damp(this.sizes.get(node.id) ?? target, target, 4, dt);
      this.sizes.set(node.id, size);

      state[i * 4] = size * QUAD_PER_SIZE * k * (1 + 0.2 * glow);
      state[i * 4 + 1] = glow;
      state[i * 4 + 2] = Math.min(
        1,
        vis * (0.55 + 0.45 * front) * (rt.highContrast ? 1.3 : 1),
      );
      state[i * 4 + 3] = (0.12 * vis + 0.26 * glow) * (0.4 + 0.6 * front);
    }
    this.aPos.needsUpdate = true;
    this.aState.needsUpdate = true;

    // Threads: draw in after the nodes land; spotlit ones carry light.
    const start = threadsStart(layout.layerCount);
    const rest = lin(0.075) * hc;
    const dim = lin(0.042) * hc;
    for (const t of this.threads.values()) {
      const on = spot.has(t.layout.projectId);
      t.on = damp(t.on, on ? 1 : 0, 5, dt);
      const u = t.uniforms;
      u.uOn.value = t.on;
      u.uBase.value = spot.size ? dim : rest;
      if (!playing) u.uDraw.value = 0;
      else {
        const from = Math.max(
          rt.introAt + start + t.order * INTRO.threadStagger,
          t.bornAt,
        );
        const p = Math.min(1, Math.max(0, (rt.time - from) / INTRO.threadDur));
        // Ease in-out: the pen accelerates off the top node and settles at the last.
        u.uDraw.value = p < 1 ? p * p * (3 - 2 * p) * 1.001 : 1.001;
      }
      t.mesh.visible = u.uDraw.value > 0.001;
    }
  }

  dispose() {
    for (const l of this.layers) for (const m of l.materials) m.dispose();
    for (const t of this.threads.values()) this.disposeThread(t);
    this.threads.clear();
    this.spineMesh?.geometry.dispose();
    this.nodeGeo?.dispose();
    this.ringGeo.dispose();
    this.innerGeo.dispose();
    this.tickGeo.dispose();
    this.discGeo.dispose();
    this.quadGeo.dispose();
    this.floorGeo.dispose();
    this.floorMat.dispose();
    this.spineMat.dispose();
    this.coreMat.dispose();
    this.haloMat.dispose();
    this.group.clear();
  }
}
