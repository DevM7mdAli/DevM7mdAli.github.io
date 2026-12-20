import * as THREE from "three";

/**
 * The commit line's shape. It is a closed-form curve in station units `s`
 * (station i sits at s = i), so the camera, the screens, the tube and the
 * floor shader all agree on where the line is without sampling anything.
 *
 * z runs straight ahead (-z); x and y are a pair of slow sines that give the
 * line its soft S-bends.
 */

/** World units between two stations along -z. */
export const STATION_GAP = 16;

/** Lateral sway. Mirrored (`mirror = -1`) for RTL so the whole walk flips. */
export function pathX(s: number, mirror: number): number {
  return mirror * (2.6 * Math.sin(0.9 * s + 0.6) + 1.2 * Math.sin(0.37 * s + 2.0));
}

/** A gentle rise and fall, small enough to read as "3D" and not as hills. */
export function pathY(s: number): number {
  return 0.35 * Math.sin(0.7 * s + 1.3);
}

export function pathZ(s: number): number {
  return -s * STATION_GAP;
}

/** GLSL twin of pathX, for the floor glow. Keep the constants in sync. */
export const PATH_X_GLSL = /* glsl */ `
  float pathX(float s, float mirror) {
    return mirror * (2.6 * sin(0.9 * s + 0.6) + 1.2 * sin(0.37 * s + 2.0));
  }
`;

export function pathPoint(s: number, mirror: number, target: THREE.Vector3): THREE.Vector3 {
  return target.set(pathX(s, mirror), pathY(s), pathZ(s));
}

/** Horizontal unit tangent (forward) at s. */
export function pathForward(s: number, mirror: number, target: THREE.Vector3): THREE.Vector3 {
  const e = 0.01;
  const dx = pathX(s + e, mirror) - pathX(s - e, mirror);
  const dz = pathZ(s + e) - pathZ(s - e);
  return target.set(dx, 0, dz).normalize();
}

/**
 * The line as a three.js Curve over [sMin, sMax]. `getPointAt` is overridden
 * to skip arc-length reparametrisation, so a TubeGeometry built from it has
 * uv.x linear in s, which the line shader uses for its head and pulse.
 */
export class WalkCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    public sMin: number,
    public sMax: number,
    public mirror: number,
  ) {
    super();
  }
  override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    return pathPoint(this.sMin + (this.sMax - this.sMin) * t, this.mirror, target);
  }
  override getPointAt(u: number, target = new THREE.Vector3()): THREE.Vector3 {
    return this.getPoint(u, target);
  }
  override getTangentAt(u: number, target = new THREE.Vector3()): THREE.Vector3 {
    return this.getTangent(u, target);
  }
}
