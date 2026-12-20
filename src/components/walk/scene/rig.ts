import * as THREE from "three";
import { pathPoint } from "./path";
import { CAM_H, SCREEN_H, SCREEN_W, type WalkWorld } from "./world";
import type { FogUniforms } from "./materials";
import type { ViewportRect } from "../types";

const DAMP = 3.8;
const POINTER_DAMP = 2.4;
const LOOK_AHEAD = 0.8;
/** |s - i| below which the camera is fully in its parked pose. */
const PARK_IN = 0.04;
/** |s - i| at which the parked pose has fully handed back to travel. */
const PARK_OUT = 0.5;
/** The copy is on screen roughly while |s - i| < 0.3: calm the line then. */
const CALM_IN = 0.3;
const CALM_OUT = 0.5;

// Parked framing, in CSS px of the stage: the screen must clear the nav
// pill at the top and keep this much air above the copy block.
const NAV_CLEAR_PX = 92;
const COPY_GAP_PX = 36;
/** A yawed screen's near edge projects taller than its centre: allow for it. */
const PERSPECTIVE_PAD = 1.1;
/** Padding around the copy box for the calm zone, in stage fractions. */
const CALM_PAD = 0.015;

const UP = new THREE.Vector3(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export type Pointer = { x: number; y: number };

/** Where the copy probably is when it hasn't been measured (y down). */
function estimateCopy(aspect: number, mirror: number, out: ViewportRect): ViewportRect {
  const t = smooth(0.6, 1.3, aspect);
  const left = lerp(0.06, 0.1, t);
  const right = lerp(0.94, 0.5, t);
  out.left = mirror > 0 ? left : 1 - right;
  out.right = mirror > 0 ? right : 1 - left;
  out.top = lerp(0.62, 0.58, t);
  out.bottom = lerp(0.9, 0.89, t);
  return out;
}

/**
 * Turns the path position `s` into a camera pose.
 *
 * Travelling, the camera rides the line at eye height and looks down it.
 * Near station i it blends into a parked pose fitted to the stage: the
 * screen goes in the band between the nav and that station's copy block
 * (measured, or estimated), as large as the band allows up to a target
 * share of the frame, then the camera aims off-centre so the screen lands
 * upper-right (upper-left in RTL; centred on portrait).
 */
export class CameraRig {
  /** Damped path position. NaN until the first frame snaps it. */
  s = Number.NaN;
  /** 0 travelling … 1 parked at a station. */
  parked = 0;
  /** How strongly to calm the line behind the copy (0..1). */
  calm = 0;
  /** The copy box the calm zone should cover (y down). */
  readonly calmRect: ViewportRect = { left: 0, top: 0, right: 0, bottom: 0 };
  private readonly guess: ViewportRect = { left: 0, top: 0, right: 0, bottom: 0 };
  private px = 0;
  private py = 0;
  private lastAspect = 0;

  // Scratch vectors, reused every frame.
  private readonly posT = new THREE.Vector3();
  private readonly lookT = new THREE.Vector3();
  private readonly posS = new THREE.Vector3();
  private readonly lookS = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly f = new THREE.Vector3();
  private readonly r = new THREE.Vector3();
  private readonly u = new THREE.Vector3();

  update(
    camera: THREE.PerspectiveCamera,
    world: WalkWorld,
    target: number,
    delta: number,
    pointer: Pointer | null,
    /** Stage height in CSS px. */
    viewportH: number,
    copy: readonly (ViewportRect | null)[] | null,
  ) {
    // A long gap means we were paused off-screen: snap, don't sweep.
    if (Number.isNaN(this.s) || !(delta >= 0 && delta <= 0.25)) this.s = target;
    else this.s = THREE.MathUtils.damp(this.s, target, DAMP, delta);
    const s = this.s;
    const mirror = world.mirror;

    // Portrait screens get a wider lens and a centred-high framing.
    const aspect = camera.aspect;
    const t = smooth(0.6, 1.3, aspect);
    if (aspect !== this.lastAspect) {
      this.lastAspect = aspect;
      camera.fov = lerp(56, 38, t);
      camera.updateProjectionMatrix();
    }
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);

    // Travel pose.
    pathPoint(s, mirror, this.posT).y += CAM_H;
    pathPoint(s + LOOK_AHEAD, mirror, this.lookT).y += CAM_H * 0.55;
    this.pos.copy(this.posT);
    this.look.copy(this.lookT);
    this.parked = 0;
    this.calm = 0;

    // Parked pose for the nearest station, blended in by distance.
    const n = world.layouts.length;
    if (n > 0) {
      const i = Math.min(n - 1, Math.max(0, Math.round(s)));
      const d = Math.abs(s - i);
      const w = 1 - smooth(PARK_IN, PARK_OUT, d);
      this.parked = w;
      this.calm = 1 - smooth(CALM_IN, CALM_OUT, d);
      const rect = copy?.[i] ?? estimateCopy(aspect, mirror, this.guess);
      // Portrait copy spans the stage width even when a short title doesn't:
      // calm the whole band there.
      this.calmRect.left = lerp(0, rect.left, t);
      this.calmRect.right = lerp(1, rect.right, t);
      this.calmRect.top = rect.top;
      this.calmRect.bottom = rect.bottom;
      if (w > 0) {
        const L = world.layouts[i];
        // The band the screen may use, in stage fractions (y down).
        const h = Math.max(viewportH, 1);
        const bandTop = Math.min(0.2, NAV_CLEAR_PX / h);
        const bandBottom = Math.max(bandTop + 0.12, rect.top - COPY_GAP_PX / h);
        // Size: the target share of the frame, shrunk to fit the band; on
        // portrait the width target usually binds first.
        const fracH = Math.min(lerp(0.28, 0.42, t), (bandBottom - bandTop) / PERSPECTIVE_PAD);
        const fracW = lerp(0.84, 0.56, t);
        const dist = Math.max(SCREEN_H / (2 * tanV * fracH), SCREEN_W / (2 * tanV * aspect * fracW));
        // Vertical: preferred height, clamped so the whole screen stays in
        // the band.
        const hFrac = (SCREEN_H / (2 * dist * tanV)) * PERSPECTIVE_PAD;
        const lo = bandTop + hFrac / 2;
        const hi = bandBottom - hFrac / 2;
        const cy = lo <= hi ? Math.min(hi, Math.max(lo, lerp(0.335, 0.4, t))) : (bandTop + bandBottom) / 2;
        const oy = 1 - 2 * cy;
        // Horizontal: off to the screen side on landscape, but never past
        // the frame edge.
        const wFrac = SCREEN_W / (2 * dist * tanV * aspect);
        const cx = Math.min(0.5 + lerp(0, 0.15, t), 0.975 - wFrac / 2);
        const ox = (2 * Math.max(0.5, cx) - 1) * mirror;

        this.posS.copy(L.center).addScaledVector(L.toView, dist);
        this.posS.y = L.view.y;

        // Aim off-centre: shift the look target opposite the desired offset.
        this.f.subVectors(L.center, this.posS);
        const D = this.f.length();
        this.f.divideScalar(D);
        this.r.crossVectors(this.f, UP).normalize();
        this.u.crossVectors(this.r, this.f);
        const halfH = D * tanV;
        this.lookS
          .copy(L.center)
          .addScaledVector(this.r, -ox * halfH * aspect)
          .addScaledVector(this.u, -oy * halfH);

        this.pos.lerp(this.posS, w);
        this.look.lerp(this.lookS, w);
      }
    }

    // Pointer parallax: move the eye a touch, keep the target. The near
    // screen shifts against the far line, which is what sells the depth.
    const dt = Math.min(Math.max(delta, 0), 0.1);
    this.px = THREE.MathUtils.damp(this.px, pointer?.x ?? 0, POINTER_DAMP, dt);
    this.py = THREE.MathUtils.damp(this.py, pointer?.y ?? 0, POINTER_DAMP, dt);
    if (this.px !== 0 || this.py !== 0) {
      this.f.subVectors(this.look, this.pos).normalize();
      this.r.crossVectors(this.f, UP).normalize();
      this.pos.addScaledVector(this.r, this.px * 0.45).addScaledVector(UP, this.py * 0.25);
    }

    camera.position.copy(this.pos);
    camera.lookAt(this.look);
  }
}

/** Point the shared calm zone at the rig's current copy box. */
export function updateCalmZone(u: FogUniforms, rig: CameraRig) {
  const r = rig.calmRect;
  // Stage fractions (y down) to GL viewport fractions (y up), padded.
  u.uCalmRect.value.set(r.left - CALM_PAD, 1 - r.bottom - CALM_PAD, r.right + CALM_PAD, 1 - r.top + CALM_PAD);
  u.uCalm.value = rig.calm;
}
