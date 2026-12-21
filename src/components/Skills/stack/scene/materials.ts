import * as THREE from "three";
import { VOID } from "../../../walk/scene/materials";

/**
 * Every material in the stack. Same rules as the project walk:
 *
 * - All of them write linear colour and let three convert it
 *   (`colorspace_fragment`), so they look the same with and without the
 *   postprocessing composer.
 * - Almost everything is additive light on the void: fading a thing out
 *   leaves what's behind it untouched instead of drawing a dark stroke.
 * - Brightness budget: bloom picks up luminance above ~1. Only the travelling
 *   packet on a lit thread and the hot centre of a lit node go over it; rings,
 *   resting threads, halos and the floor stay under, so they render crisp.
 */

export { VOID };
/** Linear chrome, the walk's accent (luminance ~0.32). */
export const CHROME = new THREE.Color().setRGB(0.31, 0.32, 0.345);

/** Display (sRGB) brightness → the linear value that shows as it. */
export const lin = (srgb: number) => Math.pow(srgb, 2.2);

export type FogUniforms = {
  uFogColor: { value: THREE.Color };
  /** Fog starts this far from the camera (moves with the camera distance). */
  uFogNear: { value: number };
  uFogDensity: { value: number };
};

export function createFogUniforms(): FogUniforms {
  return {
    uFogColor: { value: VOID.clone() },
    uFogNear: { value: 9 },
    uFogDensity: { value: 0.075 },
  };
}

const FOG_GLSL = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogDensity;
  // Exponential-squared fog (THREE.FogExp2's curve) starting at uFogNear.
  float fogAmount(float depth) {
    float d = max(depth - uFogNear, 0.0) * uFogDensity;
    return 1.0 - exp(-d * d);
  }
`;

const DEPTH_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const additive = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
} as const;

// ── Hairlines (rings, ticks) ────────────────────────────────────────────

export type LineUniforms = FogUniforms & {
  uColor: { value: THREE.Color };
  uAlpha: { value: number };
};

/** Additive hairline: colour × alpha, faded by fog. */
export function createLineMaterial(fog: FogUniforms, color: THREE.Color) {
  const uniforms: LineUniforms = {
    ...fog,
    uColor: { value: color },
    uAlpha: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DEPTH_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      uniform vec3 uColor;
      uniform float uAlpha;
      varying float vDepth;
      void main() {
        vec3 col = uColor * uAlpha * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    ...additive,
  });
  // Rings are drawn after the node cores and test against them, so a ring
  // passing behind a commit dot is hidden by it.
  material.depthTest = true;
  return { material, uniforms };
}

/** The whisper of a disc filling each layer, brightest toward the rim. */
export function createDiscMaterial(fog: FogUniforms) {
  const uniforms = { ...fog, uAlpha: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DEPTH_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      uniform float uAlpha;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float a = uAlpha * (0.55 + 0.45 * smoothstep(0.2, 1.0, r)) * (1.0 - smoothstep(0.985, 1.0, r));
        vec3 col = vec3(0.9, 0.92, 0.96) * a * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    ...additive,
    side: THREE.DoubleSide,
  });
  return { material, uniforms };
}

// ── Spine ───────────────────────────────────────────────────────────────

/** The commit line through the middle: faint, fading at both ends, a slow pulse running down. */
export function createSpineMaterial(fog: FogUniforms, time: { value: number }) {
  const uniforms = { ...fog, uTime: time, uAlpha: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DEPTH_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        float ends = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        // vUv.y = 1 at the top: the pulse travels down the stack.
        float pulse = pow(fract(vUv.y * 1.2 + uTime * 0.09), 22.0);
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        vec3 col = chrome * (0.42 + pulse * 1.1) * ends * uAlpha * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    ...additive,
  });
  return { material, uniforms };
}

// ── Floor ───────────────────────────────────────────────────────────────

/** A barely-there grid far below, world-space so it never swims. */
export function createFloorMaterial(fog: FogUniforms) {
  const uniforms = { ...fog, uAlpha: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying float vDepth;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      uniform float uAlpha;
      varying vec3 vWorld;
      varying float vDepth;
      float gridLine(vec2 xz, float step) {
        vec2 q = xz / step;
        vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
        return 1.0 - min(min(g.x, g.y), 1.0);
      }
      void main() {
        vec2 xz = vWorld.xz;
        float minor = gridLine(xz, 1.0);
        float major = gridLine(xz, 4.0);
        float r = length(xz);
        float fade = 1.0 - smoothstep(3.0, 14.0, r);
        vec3 col = vec3(0.62, 0.64, 0.68) * (minor * 0.0045 + major * 0.0085);
        // A pool of light under the stack.
        col += vec3(0.31, 0.32, 0.345) * exp(-r * r * 0.06) * 0.008;
        col *= fade * uAlpha * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    ...additive,
  });
  return { material, uniforms };
}

// ── Commit dots (instanced) ─────────────────────────────────────────────

/**
 * Commit-dot geometry: a quad per node, expanded to face the camera in the
 * vertex shader. Per-instance:
 *   aPos   — world position (moves during the intro)
 *   aState — quad half-size, glow 0..1, core alpha, halo alpha
 *   aStyle — stroke strength (dimmer for tools with no shipped project)
 *
 * The visible disc fills the inner DISC fraction of the quad; the rest is
 * room for the halo.
 */
const DISC = 0.22;

const NODE_VERT = /* glsl */ `
  attribute vec3 aPos;
  attribute vec4 aState;
  attribute float aStyle;
  varying vec2 vUv;
  varying float vDepth;
  varying vec4 vState;
  varying float vStyle;
  void main() {
    vUv = uv;
    vState = aState;
    vStyle = aStyle;
    vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
    mv.xy += position.xy * aState.x;
    // Nudged toward the camera so the thread running through the node is
    // hidden behind its dot instead of cutting across it.
    mv.z += 0.22;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export type NodeUniforms = FogUniforms & { uHot: { value: number } };

/** Dark core, chrome stroke, a hot centre when lit. Writes depth. */
export function createNodeCoreMaterial(
  fog: FogUniforms,
  hot: { value: number },
) {
  const uniforms: NodeUniforms = { ...fog, uHot: hot };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: NODE_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      uniform float uHot;
      varying vec2 vUv;
      varying float vDepth;
      varying vec4 vState;
      varying float vStyle;
      void main() {
        float glow = vState.y;
        float alpha = vState.z;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float aa = fwidth(r) * 1.25;
        float disc = 1.0 - smoothstep(${DISC.toFixed(3)} - aa, ${DISC.toFixed(3)} + aa, r);
        float a = disc * alpha;
        if (a < 0.02) discard;
        const float W = 0.034;
        float stroke = 1.0 - smoothstep(W - aa, W + aa, abs(r - (${DISC.toFixed(3)} - W)));
        float inner = 1.0 - smoothstep(0.105 - aa, 0.105 + aa, r);
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        vec3 col = vec3(0.028, 0.03, 0.034);
        // Stroke: silver at rest (under the bloom threshold), hot when lit.
        col = mix(col, chrome * mix(2.6 * vStyle, uHot, glow), stroke);
        // Lit: the dark core fills with a hot centre.
        col = mix(col, chrome * min(uHot, 2.8), inner * glow);
        float f = fogAmount(vDepth);
        col = mix(col, uFogColor, f);
        gl_FragColor = vec4(col, a * (1.0 - f * 0.6));
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  });
}

/** Soft additive halo around the dot. Under the bloom threshold. */
export function createNodeHaloMaterial(fog: FogUniforms) {
  const uniforms = { ...fog };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: NODE_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      varying vec2 vUv;
      varying float vDepth;
      varying vec4 vState;
      varying float vStyle;
      void main() {
        float h = vState.w;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float outside = smoothstep(${DISC.toFixed(3)} - 0.01, ${DISC.toFixed(3)} + 0.04, r);
        float g = (exp(-r * r * 16.0) + 0.08 * exp(-r * r * 5.0)) * h * outside * (1.0 - smoothstep(0.85, 1.0, r));
        if (g < 0.002) discard;
        vec3 col = vec3(0.82, 0.85, 0.92) * g * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    ...additive,
    depthTest: true,
  });
}

// ── Threads ─────────────────────────────────────────────────────────────

export type ThreadUniforms = FogUniforms & {
  uTime: { value: number };
  /** Packet brightness: overdriven past 1 with bloom, just under without. */
  uHot: { value: number };
  /** 0..1, spotlit. */
  uOn: { value: number };
  /** 0..1, how much of the thread is drawn (intro / arrival). */
  uDraw: { value: number };
  /** Resting brightness (linear). */
  uBase: { value: number };
  /** Per-thread phase offset, so packets don't march in lockstep. */
  uPhase: { value: number };
};

/**
 * A project thread: barely there at rest; spotlit, a steady line with a
 * packet of light travelling down it from the top layer.
 */
export function createThreadMaterial(
  fog: FogUniforms,
  time: { value: number },
  hot: { value: number },
  phase: number,
) {
  const uniforms: ThreadUniforms = {
    ...fog,
    uTime: time,
    uHot: hot,
    uOn: { value: 0 },
    uDraw: { value: 0 },
    uBase: { value: 0 },
    uPhase: { value: phase },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying float vU;
      varying float vDepth;
      void main() {
        vU = uv.x;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      uniform float uTime;
      uniform float uHot;
      uniform float uOn;
      uniform float uDraw;
      uniform float uBase;
      uniform float uPhase;
      varying float vU;
      varying float vDepth;
      void main() {
        if (vU > uDraw) discard;
        float pk = pow(fract(vU * 1.4 - uTime * 0.55 + uPhase), 16.0);
        float b = uBase * (1.0 - uOn) + uOn * (0.5 + pk * uHot);
        // While drawing, the pen tip glows.
        float tip = smoothstep(uDraw - 0.06, uDraw, vU) * (1.0 - step(0.999, uDraw));
        b += tip * 0.35;
        vec3 col = vec3(0.86, 0.89, 0.95) * b * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    ...additive,
    depthTest: true,
  });
  return { material, uniforms };
}
