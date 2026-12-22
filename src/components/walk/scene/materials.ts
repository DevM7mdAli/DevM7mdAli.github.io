import * as THREE from "three";
import { PATH_X_GLSL, STATION_GAP } from "./path";

/**
 * Every custom material in the walk. They share one set of fog uniforms so
 * the whole scene fades into the same void, and they all write linear colour
 * then let three convert to the output colour space (`colorspace_fragment`),
 * so they look the same with and without the postprocessing composer.
 *
 * Brightness budget: bloom only picks up luminance above ~1. The line and
 * the commit nodes go over it on purpose; screenshots, rims and floor light
 * stay under it so they render crisp.
 */

export const VOID = new THREE.Color("#08090b");
/**
 * The accent, from the DM mark: a cool chrome. Linear RGB, scaled to the same
 * luminance (~0.32) the old chrome had, so the bloom budget below is unchanged.
 */
export const CHROME = new THREE.Color().setRGB(0.31, 0.32, 0.345);
export const FOG_DENSITY = 0.022;

/**
 * Uniforms every material shares: fog, plus the "calm zone", a soft patch
 * of the viewport behind the copy overlay where the line, branches and
 * nodes fade while the camera is parked, so the text sits on quiet dark.
 */
export type FogUniforms = {
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uCalm: { value: number };
  /** Copy box in viewport fractions, GL orientation: (minX, minY, maxX, maxY), y up. */
  uCalmRect: { value: THREE.Vector4 };
  uViewport: { value: THREE.Vector2 };
};

export function createFogUniforms(): FogUniforms {
  return {
    uFogColor: { value: VOID.clone() },
    uFogDensity: { value: FOG_DENSITY },
    uCalm: { value: 0 },
    uCalmRect: { value: new THREE.Vector4(0.1, 0.1, 0.5, 0.42) },
    uViewport: { value: new THREE.Vector2(1, 1) },
  };
}

// Fragment-only (uses gl_FragCoord).
const CALM_GLSL = /* glsl */ `
  uniform float uCalm;
  uniform vec4 uCalmRect;
  uniform vec2 uViewport;
  float calmFactor() {
    vec2 q = gl_FragCoord.xy / uViewport;
    vec2 c = (uCalmRect.xy + uCalmRect.zw) * 0.5;
    vec2 d = abs(q - c) - (uCalmRect.zw - uCalmRect.xy) * 0.5;
    // Distance outside the box in viewport-height units (isotropic feather).
    d.x *= uViewport.x / uViewport.y;
    float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    float inside = 1.0 - smoothstep(0.0, 0.1, dist);
    return 1.0 - uCalm * inside;
  }
`;

const FOG_GLSL = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  // Exponential-squared fog (same curve as THREE.FogExp2), starting at near.
  float fogAmount(float depth, float near) {
    float d = max(depth - near, 0.0) * uFogDensity;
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

// Rounded-box SDF in the plane's own units (height = 1).
const ROUND_BOX_GLSL = /* glsl */ `
  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`;

// ── Line ────────────────────────────────────────────────────────────────

export type LineUniforms = FogUniforms & {
  uTime: { value: number };
  /**
   * Core colour. Overdriven (past 1) when bloom is on so it blooms; just
   * under 1 without bloom, where overdrive would only clip.
   */
  uCore: { value: THREE.Color };
  /** s up to which the line is fully lit; past it, it falls to a ghost. */
  uHead: { value: number };
  uSMin: { value: number };
  uSRange: { value: number };
};

const LINE_VERT = /* glsl */ `
  uniform float uSMin;
  uniform float uSRange;
  varying float vS;
  varying float vDepth;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vS = uSMin + uv.x * uSRange;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const LINE_SHARED_FRAG = /* glsl */ `
  ${FOG_GLSL}
  ${CALM_GLSL}
  uniform float uTime;
  uniform float uHead;
  varying float vS;
  varying float vDepth;
  varying vec3 vNormal;
  varying vec3 vView;
  float lineLight() {
    // Lit up to the head (just past the camera), a dim ghost track beyond:
    // the hero's "drawn line over a ghost track", in depth.
    float lit = mix(0.32, 1.0, 1.0 - smoothstep(uHead, uHead + 1.4, vS));
    // A soft packet of light travelling forward along the line.
    float phase = fract((vS - uTime * 0.32) / 3.2);
    float pulse = pow(phase, 14.0);
    return lit * (1.0 + pulse * 0.9) * calmFactor();
  }
`;

/** The hot core of the line. Over the bloom threshold. */
export function createLineCoreMaterial(u: LineUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: LINE_VERT,
    fragmentShader: /* glsl */ `
      ${LINE_SHARED_FRAG}
      uniform vec3 uCore;
      void main() {
        // With bloom the core is overdriven past the threshold; a slight
        // blue lean keeps the clamp reading as cool chrome, not paper white.
        vec3 hot = uCore;
        // Additive light, so where it fades (fog, calm zone) it leaves the
        // floor glow behind it untouched instead of drawing a dark stroke.
        vec3 col = hot * lineLight() * (1.0 - fogAmount(vDepth, 2.0));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/** A wider, soft additive sheath: the glow that works without bloom too. */
export function createLineHaloMaterial(u: LineUniforms, strength: number) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uStrength: { value: strength } },
    vertexShader: LINE_VERT,
    fragmentShader: /* glsl */ `
      ${LINE_SHARED_FRAG}
      uniform float uStrength;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float a = pow(facing, 3.0) * uStrength * lineLight();
        a *= (1.0 - fogAmount(vDepth, 2.0)) * smoothstep(1.5, 7.0, vDepth);
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        gl_FragColor = vec4(chrome * a, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/** Unlit thin lines (branches, connectors): fog plus the calm zone. */
export function createFlatMaterial(fog: FogUniforms, color: THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fog, uColor: { value: color } },
    vertexShader: DEPTH_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      ${CALM_GLSL}
      uniform vec3 uColor;
      varying float vDepth;
      void main() {
        // Additive, like the line: fading leaves what's behind untouched.
        vec3 col = uColor * calmFactor() * (1.0 - fogAmount(vDepth, 0.0));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

// ── Screens ─────────────────────────────────────────────────────────────

export type ScreenUniforms = FogUniforms & {
  uMap: { value: THREE.Texture | null };
  uHasMap: { value: number };
  uUvScale: { value: THREE.Vector2 };
  uUvOffset: { value: THREE.Vector2 };
  uAspect: { value: number };
  uColor: { value: THREE.Color };
  uFocus: { value: number };
  uLoaded: { value: number };
  /** 1 = present, 0 = gone: screens already walked past fade out. */
  uShow: { value: number };
};

export function createScreenMaterial(fog: FogUniforms, color: THREE.Color, aspect: number) {
  const uniforms: ScreenUniforms = {
    ...fog,
    uMap: { value: null },
    uHasMap: { value: 0 },
    uUvScale: { value: new THREE.Vector2(1, 1) },
    uUvOffset: { value: new THREE.Vector2(0, 0) },
    uAspect: { value: aspect },
    uColor: { value: color },
    uFocus: { value: 0 },
    uLoaded: { value: 0 },
    uShow: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DEPTH_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      ${ROUND_BOX_GLSL}
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec2 uUvScale;
      uniform vec2 uUvOffset;
      uniform float uAspect;
      uniform vec3 uColor;
      uniform float uFocus;
      uniform float uLoaded;
      uniform float uShow;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec2 half_ = vec2(uAspect * 0.5, 0.5);
        float d = sdRoundBox(p, half_, 0.045);
        float aa = fwidth(d) * 1.2;
        float mask = (1.0 - smoothstep(-aa, aa, d)) * uShow;
        if (mask < 0.002) discard;

        // Image sits inside a thin dark bezel.
        float bezel = 0.022;
        float imgMask = 1.0 - smoothstep(-aa, aa, d + bezel);
        vec2 uv = vUv * uUvScale + uUvOffset;
        // Outside the image's own uv range is letterbox: dark glass.
        vec2 inUv = step(vec2(0.0), uv) * step(uv, vec2(1.0));
        float inImg = inUv.x * inUv.y * uHasMap * uLoaded;
        vec3 img = texture2D(uMap, clamp(uv, 0.0, 1.0)).rgb;
        // Stay under the bloom threshold: a white page must not bloom.
        img *= 0.93;

        vec3 glass = vec3(0.018, 0.02, 0.024) + uColor * 0.06;
        vec3 col = mix(glass, img, imgMask * inImg);

        // Faint glass sheen across the top-left.
        float sheen = smoothstep(0.35, 1.25, vUv.y * 0.9 + (1.0 - vUv.x) * 0.45);
        col += vec3(0.035) * sheen * imgMask;

        // Rim: a thin line of the station colour on the outer edge.
        float rim = 1.0 - smoothstep(0.0, 0.004 + aa, abs(d + 0.005));
        vec3 rimCol = mix(uColor, vec3(1.0), 0.25) * (0.55 + 0.35 * uFocus);
        col = mix(col, rimCol, rim);

        // Screens we're not parked at sit a little back in the dark.
        col *= mix(0.4, 1.0, uFocus);
        col = mix(col, uFogColor, fogAmount(vDepth, 11.0));
        gl_FragColor = vec4(col, mask);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    toneMapped: false,
  });
  return { material, uniforms };
}

/** Soft coloured halo behind a screen. Additive, so it only adds light. */
export function createScreenGlowMaterial(fog: FogUniforms, color: THREE.Color, aspect: number, pad: number) {
  const uniforms = {
    ...fog,
    uColor: { value: color },
    uAspect: { value: aspect },
    uPad: { value: pad },
    uFocus: { value: 0 },
    uShow: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DEPTH_VERT,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      ${ROUND_BOX_GLSL}
      uniform vec3 uColor;
      uniform float uAspect;
      uniform float uPad;
      uniform float uFocus;
      uniform float uShow;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        // Measure in screen-height units: the plane is the screen plus
        // pad on every side, so the falloff starts at the screen's edge
        // and reaches zero exactly at the plane's edge (no visible quad).
        vec2 p = (vUv - 0.5) * vec2(uAspect + 2.0 * uPad, 1.0 + 2.0 * uPad);
        float d = sdRoundBox(p, vec2(uAspect * 0.5, 0.5), 0.045);
        float edge = 1.0 - smoothstep(0.0, uPad, max(d, 0.0));
        float g = edge * edge * exp(-max(d, 0.0) * 7.0);
        g *= (0.1 + 0.22 * uFocus) * uShow;
        g *= 1.0 - fogAmount(vDepth, 10.0);
        gl_FragColor = vec4(uColor * g, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  return { material, uniforms };
}

// ── Commit nodes ────────────────────────────────────────────────────────

/** Camera-facing commit dot: dark core, chrome ring, a pulse when parked. */
export function createNodeMaterial(fog: FogUniforms, time: { value: number }) {
  const uniforms = { ...fog, uTime: time, uFocus: { value: 0 }, uSize: { value: 0.55 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uSize;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        vUv = uv;
        // Billboard: expand the quad in view space, nudged toward the camera
        // so the tube passing through the node never cuts it.
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * uSize;
        mv.z += 0.3;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      ${FOG_GLSL}
      ${CALM_GLSL}
      uniform float uTime;
      uniform float uFocus;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float aa = fwidth(r) * 1.5;
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        // Hero commit dot: a dark disc with a chrome stroke.
        float disc = 1.0 - smoothstep(0.30 - aa, 0.30 + aa, r);
        float stroke = 1.0 - smoothstep(0.06 - aa, 0.06 + aa, abs(r - 0.25));
        float inner = 1.0 - smoothstep(0.08 - aa, 0.08 + aa, r);
        // Pulse: a ring that expands and fades, every 2.4 s, while parked.
        float t = fract(uTime / 2.4);
        float ringR = mix(0.32, 0.95, t);
        float ring = (1.0 - smoothstep(0.0, 0.03 + aa, abs(r - ringR))) * (1.0 - t) * uFocus;
        float halo = exp(-r * r * 9.0) * (0.35 + 0.35 * uFocus);

        vec3 inside = vec3(0.03, 0.032, 0.036);
        inside = mix(inside, chrome * (3.0 + 2.5 * uFocus), stroke);
        inside = mix(inside, chrome * 2.4 * uFocus + vec3(0.02), inner);
        vec3 outside = chrome * 1.6;
        float aOut = max(halo, ring * 0.8);
        vec3 col = mix(outside, inside, disc);
        float a = mix(aOut, 1.0, disc);
        float f = fogAmount(vDepth, 4.0);
        col = mix(col, uFogColor, f);
        a *= (1.0 - f) * calmFactor();
        if (a < 0.003) discard;
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return { material, uniforms };
}

// ── Floor ───────────────────────────────────────────────────────────────

export const MAX_POOLS = 8;

export type FloorUniforms = FogUniforms & {
  uMirror: { value: number };
  uPoolPos: { value: THREE.Vector2[] };
  uPoolColor: { value: THREE.Color[] };
  uPoolStrength: { value: number[] };
  uPoolCount: { value: number };
};

/**
 * A barely-there grid that catches the line's glow and a pool of colour
 * under each screen. World-space so it never swims.
 */
export function createFloorMaterial(fog: FogUniforms, mirror: number) {
  const uniforms: FloorUniforms = {
    ...fog,
    uMirror: { value: mirror },
    uPoolPos: { value: Array.from({ length: MAX_POOLS }, () => new THREE.Vector2()) },
    uPoolColor: { value: Array.from({ length: MAX_POOLS }, () => new THREE.Color()) },
    uPoolStrength: { value: new Array(MAX_POOLS).fill(0) },
    uPoolCount: { value: 0 },
  };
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
      ${CALM_GLSL}
      ${PATH_X_GLSL}
      #define MAX_POOLS ${MAX_POOLS}
      uniform float uMirror;
      uniform vec2 uPoolPos[MAX_POOLS];
      uniform vec3 uPoolColor[MAX_POOLS];
      uniform float uPoolStrength[MAX_POOLS];
      uniform int uPoolCount;
      varying vec3 vWorld;
      varying float vDepth;
      void main() {
        vec2 xz = vWorld.xz;
        // Grid: thin lines every 2 units, anti-aliased by screen derivative.
        vec2 g = abs(fract(xz / 2.0 - 0.5) - 0.5) / fwidth(xz / 2.0);
        float grid = 1.0 - min(min(g.x, g.y), 1.0);
        vec3 col = vec3(0.6, 0.62, 0.66) * grid * 0.022;

        // Chrome light spilling from the line onto the floor.
        float s = -xz.y / ${STATION_GAP.toFixed(1)};
        float dx = xz.x - pathX(s, uMirror);
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        float calm = calmFactor();
        col += chrome * exp(-dx * dx * 0.9) * 0.035 * calm;
        col += chrome * grid * exp(-dx * dx * 0.08) * 0.04 * calm;

        for (int i = 0; i < MAX_POOLS; i++) {
          if (i >= uPoolCount) break;
          vec2 q = xz - uPoolPos[i];
          float pool = exp(-dot(q, q) * 0.13);
          col += uPoolColor[i] * pool * uPoolStrength[i] * (0.6 + grid * 0.3);
        }

        float a = 1.0 - fogAmount(vDepth, 0.0);
        gl_FragColor = vec4(col * a, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  return { material, uniforms };
}

// ── Dust ────────────────────────────────────────────────────────────────

export type DustUniforms = FogUniforms & {
  uTime: { value: number };
  uCam: { value: THREE.Vector3 };
  uPixelRatio: { value: number };
  uBox: { value: THREE.Vector3 };
};

/**
 * Drifting motes in a box that wraps around the camera along z, so density
 * is constant however long the walk is and nothing has to be re-seeded.
 */
export function createDustMaterial(fog: FogUniforms, time: { value: number }, box: THREE.Vector3) {
  const uniforms: DustUniforms = {
    ...fog,
    uTime: time,
    uCam: { value: new THREE.Vector3() },
    uPixelRatio: { value: 1 },
    uBox: { value: box },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      ${FOG_GLSL}
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uCam;
      uniform float uPixelRatio;
      uniform vec3 uBox;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vec3 p = position;
        float t = uTime;
        p.x += sin(t * 0.11 + aSeed * 40.0) * 0.6;
        p.z += cos(t * 0.09 + aSeed * 23.0) * 0.6;
        // Slow rise, wrapped in y.
        p.y = mod(p.y + t * (0.05 + aSeed * 0.08), uBox.y) - 0.9;
        // Wrap z into a window that travels with the camera.
        float front = uCam.z + 6.0;
        p.z = front - mod(front - p.z, uBox.z);
        p.x += uCam.x * 0.6;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depth = -mv.z;
        gl_Position = projectionMatrix * mv;
        float size = (0.6 + aSeed * 1.4) * 14.0 / max(depth, 0.5);
        gl_PointSize = clamp(size, 0.0, 7.0) * uPixelRatio;
        float twinkle = 0.65 + 0.35 * sin(t * (0.6 + aSeed) + aSeed * 90.0);
        vAlpha = twinkle * smoothstep(0.6, 3.0, depth) * (1.0 - fogAmount(depth, 0.0));
        vWarm = step(0.82, fract(aSeed * 7.31));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r2 = dot(c, c) * 4.0;
        float a = exp(-r2 * 3.5) * vAlpha;
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.85, 0.82, 0.78), vec3(1.0, 0.32, 0.12), vWarm);
        gl_FragColor = vec4(col * a * 0.55, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  return { material, uniforms };
}
