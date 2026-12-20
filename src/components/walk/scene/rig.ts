import * as THREE from "three";
import { pathPoint } from "./path";
import { CAM_H, SCREEN_H, SCREEN_W, type WalkWorld } from "./world";
import type { FogUniforms } from "./materials";

const DAMP = 3.8;
const POINTER_DAMP = 2.4;
const LOOK_AHEAD = 0.8;
/** |s - i| below which the camera is fully in its parked pose. */
const PARK_IN = 0.04;
/** |s - i| at which the parked pose has fully handed back to travel. */
const PARK_OUT = 0.5;

const UP = new THREE.Vector3(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export type Pointer = { x: number; y: number };

/**
 * Turns the path position `s` into a camera pose.
 *
 * Travelling, the camera rides the line at eye height and looks down it.
 * Near station i it blends into a parked pose computed for the current
 * aspect ratio: pulled back just far enough that the screen fills a target
 * share of the frame, then aimed off-centre so the screen lands upper-right
 * (upper-left in RTL; centred-high on portrait), clear of the copy overlay.
 */
export class CameraRig {
  /** Damped path position. NaN until the first frame snaps it. */
  s = Number.NaN;
  /** 0 travelling … 1 parked at a station. */
  parked = 0;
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

    // Parked pose for the nearest station, blended in by distance.
    const n = world.layouts.length;
    if (n > 0) {
      const i = Math.min(n - 1, Math.max(0, Math.round(s)));
      const w = 1 - smooth(PARK_IN, PARK_OUT, Math.abs(s - i));
      this.parked = w;
      if (w > 0) {
        const L = world.layouts[i];
        const ox = lerp(0.0, 0.3, t) * mirror;
        const oy = lerp(0.33, 0.2, t);
        const fracH = lerp(0.28, 0.42, t);
        const fracW = lerp(0.84, 0.56, t);
        const dist = Math.max(SCREEN_H / (2 * tanV * fracH), SCREEN_W / (2 * tanV * aspect * fracW));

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

/**
 * Point the shared calm zone at the copy overlay for this aspect ratio:
 * bottom-left on landscape (bottom-right in RTL), the bottom band on
 * portrait, where the copy spans the full width.
 */
export function updateCalmZone(u: FogUniforms, aspect: number, mirror: number, parked: number) {
  const t = smooth(0.6, 1.3, aspect);
  const cx = lerp(0.5, 0.27, t);
  u.uCalmCenter.value.set(mirror > 0 ? cx : 1 - cx, lerp(0.2, 0.22, t));
  u.uCalmSize.value.set(lerp(0.95, 0.33, t), lerp(0.32, 0.3, t));
  u.uCalm.value = parked;
}
