import * as THREE from "three";
import type { WalkStation } from "../types";
import { S_END_OVERSHOOT, S_START } from "../timeline";
import { STATION_GAP, WalkCurve, pathForward, pathPoint, pathZ } from "./path";
import {
  CHROME,
  MAX_POOLS,
  createFlatMaterial,
  createFloorMaterial,
  createLineCoreMaterial,
  createLineHaloMaterial,
  createNodeMaterial,
  createScreenGlowMaterial,
  createScreenMaterial,
  type FloorUniforms,
  type FogUniforms,
  type LineUniforms,
  type ScreenUniforms,
} from "./materials";
import type { StationTexture } from "./textures";

// Screen geometry, in world units. 16:10.
export const SCREEN_H = 3.6;
export const SCREEN_W = SCREEN_H * 1.6;
/** How far past its commit (in station units) a screen hangs. */
const SCREEN_AHEAD = 0.62;
/** Distance from the line to the screen centre, sideways. */
const SCREEN_SIDE = 4.3;
/** Screen centre height above the line. */
const SCREEN_Y = 2.55;
/** Extra yaw past "facing the viewpoint", so the glass reads as a 3D slab. */
const SCREEN_YAW = 0.2;
/**
 * Parked, the camera stands this far off the line on the side away from the
 * screen, so the line runs between eye and screen. Whatever still crosses
 * the copy overlay is faded by the shaders' calm zone.
 */
const VIEW_SIDE = 2.2;
/** Parked eye height: higher than travel, so the horizon clears the copy. */
const PARK_H = 2.3;
/** Commit node position past the screen's anchor, in station units. */
const NODE_AHEAD = 0.3;
/** Camera eye height above the line. */
export const CAM_H = 1.45;

const FLOOR_Y = -1.1;
/** Most a wide screenshot is cropped on each side before letterboxing. */
const MAX_CROP = 0.05;
const GLOW_PAD = 0.35;

export type StationLayout = {
  /** Screen centre. */
  center: THREE.Vector3;
  /** Unit horizontal vector from the screen toward its natural viewpoint. */
  toView: THREE.Vector3;
  /** Where the camera stands when parked here (beside the line). */
  view: THREE.Vector3;
};

type StationParts = {
  screen: ScreenUniforms;
  glow: { uFocus: { value: number }; uShow: { value: number } };
  node: { uFocus: { value: number } };
  color: THREE.Color;
  pool: number;
};

export type SharedUniforms = { fog: FogUniforms; time: { value: number } };

// Deterministic jitter: the scene is identical on every mount.
function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Everything in the walk except the camera and the dust. Plain three.js,
 * mounted through <primitive>, so React never reconciles per-frame state and
 * disposal is one explicit call.
 */
export class WalkWorld {
  readonly group = new THREE.Group();
  readonly layouts: StationLayout[] = [];
  private readonly parts: StationParts[] = [];
  private readonly lineUniforms: LineUniforms;
  private readonly halo: THREE.ShaderMaterial;
  private readonly floor: FloorUniforms;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(
    stations: WalkStation[],
    readonly mirror: number,
    shared: SharedUniforms,
  ) {
    const n = stations.length;
    const tmp = new THREE.Vector3();
    const fwd = new THREE.Vector3();

    // ── Line ──────────────────────────────────────────────────────────
    const sMin = S_START - 1.6;
    const sMax = Math.max(0, n - 1) + S_END_OVERSHOOT + 6.5;
    const curve = new WalkCurve(sMin, sMax, mirror);
    const segments = Math.ceil((sMax - sMin) * 40);
    this.lineUniforms = {
      ...shared.fog,
      uTime: shared.time,
      uCore: { value: new THREE.Color(1.05, 1.1, 1.22) },
      uHead: { value: 0 },
      uSMin: { value: sMin },
      uSRange: { value: sMax - sMin },
    };
    const core = this.track(new THREE.TubeGeometry(curve, segments, 0.028, 8, false));
    const sheath = this.track(new THREE.TubeGeometry(curve, segments, 0.2, 12, false));
    const coreMat = this.trackMat(createLineCoreMaterial(this.lineUniforms));
    this.halo = this.trackMat(createLineHaloMaterial(this.lineUniforms, 0.3));
    this.group.add(new THREE.Mesh(core, coreMat));
    const sheathMesh = new THREE.Mesh(sheath, this.halo);
    sheathMesh.renderOrder = 1;
    this.group.add(sheathMesh);

    // ── Floor ─────────────────────────────────────────────────────────
    const zNear = pathZ(sMin) + 40;
    const zFar = pathZ(sMax) - 40;
    const floorGeo = this.track(new THREE.PlaneGeometry(140, zNear - zFar));
    floorGeo.rotateX(-Math.PI / 2);
    const floor = createFloorMaterial(shared.fog, mirror);
    this.floor = floor.uniforms;
    this.trackMat(floor.material);
    const floorMesh = new THREE.Mesh(floorGeo, floor.material);
    floorMesh.position.set(0, FLOOR_Y, (zNear + zFar) / 2);
    floorMesh.renderOrder = -1;
    floorMesh.frustumCulled = false;
    this.group.add(floorMesh);

    // ── Faint branches in the fog, for depth ─────────────────────────
    const branchMat = this.trackMat(
      createFlatMaterial(shared.fog, CHROME.clone().multiplyScalar(0.22)),
    );
    const ghostMat = this.trackMat(
      createFlatMaterial(shared.fog, new THREE.Color(0.05, 0.055, 0.065)),
    );
    let k = 0;
    for (let s = sMin + 1.4; s < sMax - 1.5; s += 1.15, k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const a = pathPoint(s, mirror, new THREE.Vector3());
      const reach = 9 + rand(k) * 14;
      const ahead = (1.2 + rand(k + 9) * 1.6) * STATION_GAP;
      const lift = (rand(k + 3) - 0.6) * 2.2;
      const b = new THREE.Vector3(a.x + side * reach * 0.35, a.y, a.z - ahead * 0.25);
      const c = new THREE.Vector3(a.x + side * reach, a.y + lift, a.z - ahead * 0.6);
      const d = new THREE.Vector3(a.x + side * reach * 1.05, a.y + lift, a.z - ahead);
      const g = this.track(new THREE.TubeGeometry(new THREE.CubicBezierCurve3(a, b, c, d), 64, 0.022, 5, false));
      this.group.add(new THREE.Mesh(g, branchMat));
    }
    // Two long parallel tracks far out, like neighbouring branches.
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let s = sMin; s <= sMax + 2; s += 0.5) {
        pts.push(new THREE.Vector3(side * 17 + Math.sin(s * 0.6 + side) * 2, -0.4 + Math.sin(s * 0.4) * 0.6, pathZ(s)));
      }
      const g = this.track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 6, 0.03, 5, false));
      this.group.add(new THREE.Mesh(g, ghostMat));
    }

    // ── Stations ──────────────────────────────────────────────────────
    const plane = this.track(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H));
    const glowPlane = this.track(
      new THREE.PlaneGeometry(SCREEN_W + SCREEN_H * 2 * GLOW_PAD, SCREEN_H * (1 + 2 * GLOW_PAD)),
    );
    const quad = this.track(new THREE.PlaneGeometry(2, 2));
    const aspect = SCREEN_W / SCREEN_H;
    
    stations.forEach((station, i) => {
      const color = new THREE.Color(station.color);
      // LTR: first screen on the right; alternate after that; RTL mirrors.
      const side = (i % 2 === 0 ? 1 : -1) * mirror;

      const anchor = i + SCREEN_AHEAD;
      const linePt = pathPoint(anchor, mirror, new THREE.Vector3());
      pathForward(anchor, mirror, fwd);
      const right = tmp.set(-fwd.z, 0, fwd.x);
      const center = linePt.clone().addScaledVector(right, side * SCREEN_SIDE);
      center.y = linePt.y + SCREEN_Y;
      const view = pathPoint(i, mirror, new THREE.Vector3());
      pathForward(i, mirror, fwd);
      view.x += fwd.z * side * VIEW_SIDE;
      view.z -= fwd.x * side * VIEW_SIDE;
      view.y += PARK_H;
      const toView = new THREE.Vector3(view.x - center.x, 0, view.z - center.z).normalize();
      this.layouts.push({ center, toView, view });

      const screenGroup = new THREE.Group();
      screenGroup.position.copy(center);
      screenGroup.rotation.y = Math.atan2(toView.x, toView.z) - side * SCREEN_YAW;
      this.group.add(screenGroup);

      const screen = createScreenMaterial(shared.fog, color, aspect);
      this.trackMat(screen.material);
      const screenMesh = new THREE.Mesh(plane, screen.material);
      screenMesh.renderOrder = 3;
      screenGroup.add(screenMesh);

      const glow = createScreenGlowMaterial(shared.fog, color, aspect, GLOW_PAD);
      this.trackMat(glow.material);
      const glowMesh = new THREE.Mesh(glowPlane, glow.material);
      glowMesh.position.z = -0.06;
      glowMesh.renderOrder = 2;
      screenGroup.add(glowMesh);

      const bottom = new THREE.Vector3(0, -SCREEN_H / 2 - 0.02, 0)
        .applyEuler(screenGroup.rotation)
        .add(center);

      // Commit node a little past the screen, where the line runs on into
      // the distance beside it.
      const nodePt = pathPoint(anchor + NODE_AHEAD, mirror, new THREE.Vector3());
      const node = createNodeMaterial(shared.fog, shared.time);
      this.trackMat(node.material);
      const nodeMesh = new THREE.Mesh(quad, node.material);
      nodeMesh.position.copy(nodePt);
      nodeMesh.renderOrder = 4;
      nodeMesh.frustumCulled = false;
      this.group.add(nodeMesh);

      // A thin branch from the commit up to the bottom of its screen.
      const knee = new THREE.Vector3(bottom.x, nodePt.y, bottom.z).lerp(nodePt, 0.35);
      const branch = new THREE.QuadraticBezierCurve3(nodePt, knee, bottom);
      const branchGeo = this.track(new THREE.TubeGeometry(branch, 48, 0.014, 5, false));
      const branchMat = this.trackMat(
        createFlatMaterial(shared.fog, color.clone().multiplyScalar(0.75)),
      );
      this.group.add(new THREE.Mesh(branchGeo, branchMat));

      // Floor pool, pulled a little toward the line so it reads under both.
      if (i < MAX_POOLS) {
        const px = center.x + (linePt.x - center.x) * 0.25;
        this.floor.uPoolPos.value[i].set(px, center.z);
        this.floor.uPoolColor.value[i].copy(color);
      }

      this.parts.push({
        screen: screen.uniforms,
        glow: glow.uniforms,
        node: node.uniforms,
        color,
        pool: i,
      });
    });
    this.floor.uPoolCount.value = Math.min(n, MAX_POOLS);
  }

  /** With bloom, overdrive the core; without, a stronger halo glows instead. */
  setBloom(bloom: boolean) {
    (this.halo.uniforms.uStrength as { value: number }).value = bloom ? 0.28 : 0.42;
    if (bloom) this.lineUniforms.uCore.value.setRGB(1.05, 1.1, 1.22);
    else this.lineUniforms.uCore.value.setRGB(0.86, 0.88, 0.94);
  }

  setTexture(i: number, tex: StationTexture | null) {
    const part = this.parts[i];
    if (!part) return;
    const u = part.screen;
    if (!tex) {
      u.uMap.value = null;
      u.uHasMap.value = 0;
      u.uLoaded.value = 0;
      return;
    }
    u.uMap.value = tex.texture;
    u.uHasMap.value = 1;
    u.uLoaded.value = 1;
    // Fit without stretching. A wide image is cover-cropped at the sides,
    // but by no more than MAX_CROP each; past that it letterboxes on glass.
    // A tall one is cropped from the bottom (the top of a page matters most).
    const plane = SCREEN_W / SCREEN_H;
    if (tex.aspect > plane) {
      const sx = Math.max(plane / tex.aspect, 1 - 2 * MAX_CROP);
      const sy = (sx * tex.aspect) / plane;
      u.uUvScale.value.set(sx, sy);
      u.uUvOffset.value.set((1 - sx) / 2, (1 - sy) / 2);
    } else {
      const sy = tex.aspect / plane;
      u.uUvScale.value.set(1, sy);
      u.uUvOffset.value.set(0, 1 - sy);
    }
  }

  /** Per-frame: light the line up to just past the camera, focus stations. */
  update(s: number) {
    this.lineUniforms.uHead.value = s + 1.0;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      const d = Math.abs(s - i);
      const focus = 1 - smooth(0.0, 0.6, d);
      p.screen.uFocus.value = focus;
      p.glow.uFocus.value = focus;
      // On short windows the parked camera stands far enough back to have the
      // previous screen in front of it. Once walked past, a screen is gone.
      const show = 1 - smooth(0.6, 0.85, s - i);
      p.screen.uShow.value = show;
      p.glow.uShow.value = show;
      p.node.uFocus.value = 1 - smooth(0.05, 0.4, d);
      if (p.pool < MAX_POOLS) this.floor.uPoolStrength.value[p.pool] = 0.02 + 0.045 * focus;
    }
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.group.clear();
  }

  private track<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }
  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }
}
