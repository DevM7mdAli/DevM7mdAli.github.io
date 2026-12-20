import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { buildKeyframes, pathPositionAt } from "./timeline";
import type { ViewportRect, WalkCanvasProps, WalkStation } from "./types";
import { VOID, createFogUniforms } from "./scene/materials";
import { WalkWorld, type SharedUniforms } from "./scene/world";
import { Dust } from "./scene/dust";
import { CameraRig, updateCalmZone, type Pointer } from "./scene/rig";
import { loadStationTextures, type StationTexture } from "./scene/textures";

/**
 * The walk's WebGL scene: a camera travelling along a glowing commit line
 * past one floating screen per featured project. Lazy-loaded by
 * ProjectWalk; this module is the only thing that pulls in three.js.
 */
export default function WalkCanvas({
  stations,
  progress,
  active,
  isRtl,
  lowPower,
  onReady,
  copyRects,
}: WalkCanvasProps) {
  // Canvas GL attributes are fixed at creation, so read lowPower once here.
  const [msaa] = useState(() => lowPower);
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, lowPower ? 1.5 : 1.75]}
      flat
      camera={{ fov: 38, near: 0.1, far: 220, position: [0, 1.5, 14] }}
      gl={{ antialias: msaa, alpha: false, stencil: false, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Scene
        stations={stations}
        progress={progress}
        isRtl={isRtl}
        lowPower={lowPower}
        onReady={onReady}
        copyRects={copyRects}
      />
      {!lowPower && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.08} intensity={0.85} radius={0.72} />
          <Vignette offset={0.3} darkness={0.55} />
        </EffectComposer>
      )}
    </Canvas>
  );
}

type SceneProps = {
  stations: WalkStation[];
  progress: MotionValue<number>;
  isRtl: boolean;
  lowPower: boolean;
  onReady?: () => void;
  copyRects?: MotionValue<(ViewportRect | null)[]>;
};

function Scene({ stations, progress, isRtl, lowPower, onReady, copyRects }: SceneProps) {
  // R3F's types resolve a different @types/three copy than ours, so pin the
  // handles we use to this module's three types.
  const gl = useThree((s) => s.gl) as unknown as THREE.WebGLRenderer;
  const scene = useThree((s) => s.scene) as unknown as THREE.Scene;
  const advance = useThree((s) => s.advance);
  const frames = useMemo(() => buildKeyframes(stations.length), [stations.length]);
  const mirror = isRtl ? -1 : 1;

  // Uniform objects shared by every material: one write updates them all.
  const shared = useMemo<SharedUniforms>(() => ({ fog: createFogUniforms(), time: { value: 0 } }), []);
  const rig = useMemo(() => new CameraRig(), []);

  // World and dust are created in effects (not memos) so StrictMode's
  // mount → unmount → mount builds, disposes and rebuilds cleanly.
  useEffect(() => {
    // Fog lives in the shaders (shared uniforms), so only the void here.
    scene.background = VOID;
    return () => {
      scene.background = null;
    };
  }, [scene]);

  const [world, setWorld] = useState<WalkWorld | null>(null);
  const worldRef = useRef<WalkWorld | null>(null);
  const textures = useRef<(StationTexture | null)[]>([]);
  useEffect(() => {
    const w = new WalkWorld(stations, mirror, shared);
    textures.current.forEach((t, i) => w.setTexture(i, t));
    worldRef.current = w;
    scene.add(w.group);
    setWorld(w);
    return () => {
      if (worldRef.current === w) worldRef.current = null;
      scene.remove(w.group);
      w.dispose();
    };
  }, [stations, mirror, shared, scene]);

  useEffect(() => {
    world?.setBloom(!lowPower);
  }, [world, lowPower]);

  const [dust, setDust] = useState<Dust | null>(null);
  useEffect(() => {
    const d = new Dust(lowPower ? 250 : 1000, shared.fog, shared.time);
    scene.add(d.points);
    setDust(d);
    return () => {
      scene.remove(d.points);
      d.dispose();
    };
  }, [lowPower, shared, scene]);

  // Textures: every station resolves to its screenshot or a monogram card.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let live = true;
    textures.current = stations.map(() => null);
    setSettled(false);
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const job = loadStationTextures(stations, anisotropy, (i, result) => {
      textures.current[i] = result;
      worldRef.current?.setTexture(i, result);
    });
    job.done.then(() => {
      if (live) setSettled(true);
    });
    return () => {
      live = false;
      job.cancel();
      for (const t of textures.current) t?.texture.dispose();
      textures.current = [];
    };
  }, [stations, gl]);

  // onReady, exactly once: after all textures settled and a frame rendered.
  // advance() renders synchronously even while the frameloop is "never",
  // which also uploads textures and compiles shaders before we're on screen.
  const readyFired = useRef(false);
  useEffect(() => {
    if (!settled || !world || !dust || readyFired.current) return;
    advance(performance.now() / 1000);
    readyFired.current = true;
    onReady?.();
  }, [settled, world, dust, advance, onReady]);

  // Pointer parallax: fine pointers only, never on low-power devices.
  const pointer = useRef<Pointer | null>(null);
  useEffect(() => {
    if (lowPower || !window.matchMedia("(pointer: fine)").matches) {
      pointer.current = null;
      return;
    }
    const p: Pointer = { x: 0, y: 0 };
    pointer.current = p;
    const onMove = (e: PointerEvent) => {
      p.x = (e.clientX / window.innerWidth) * 2 - 1;
      p.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      pointer.current = null;
    };
  }, [lowPower]);

  useFrame((state, delta) => {
    const w = worldRef.current;
    if (!w) return;
    shared.time.value += Math.min(Math.max(delta, 0), 0.1);
    const target = pathPositionAt(frames, progress.get());
    // The Canvas `camera` prop above makes a PerspectiveCamera.
    const camera = state.camera as unknown as THREE.PerspectiveCamera;
    rig.update(camera, w, target, delta, pointer.current, state.size.height, copyRects?.get() ?? null);
    w.update(rig.s);
    updateCalmZone(shared.fog, rig);
    gl.getDrawingBufferSize(shared.fog.uViewport.value);
    dust?.update(camera, state.gl.getPixelRatio());
  });

  return null;
}
