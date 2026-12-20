import * as THREE from "three";
import { createDustMaterial, type DustUniforms, type FogUniforms } from "./materials";

const BOX = new THREE.Vector3(36, 10, 70);

/** Sparse drifting motes. The shader wraps them around the camera. */
export class Dust {
  readonly points: THREE.Points;
  private readonly uniforms: DustUniforms;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor(count: number, fog: FogUniforms, time: { value: number }) {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Deterministic, well-spread values (golden-ratio sequences).
      const a = (i * 0.618034) % 1;
      const b = (i * 0.754878) % 1;
      const c = (i * 0.569840) % 1;
      positions[i * 3] = (a - 0.5) * BOX.x;
      positions[i * 3 + 1] = b * BOX.y;
      positions[i * 3 + 2] = c * BOX.z;
      seeds[i] = (i * 0.4142136 + 0.13) % 1;
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    const { material, uniforms } = createDustMaterial(fog, time, BOX.clone());
    this.material = material;
    this.uniforms = uniforms;
    this.points = new THREE.Points(this.geometry, material);
    // Positions are computed in the shader, so the CPU bounds mean nothing.
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  update(camera: THREE.Camera, pixelRatio: number) {
    this.uniforms.uCam.value.copy(camera.position);
    this.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
