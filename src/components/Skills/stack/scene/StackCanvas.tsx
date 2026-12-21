import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import * as THREE from "three";
import { FOV, INTRO, cameraPose, easeOut3, type CameraPose } from "./camera";
import { VOID } from "./materials";
import { OverlayWriter } from "./overlay";
import type { StackRuntime } from "./runtime";
import { StackWorld } from "./world";

export type StackCanvasProps = {
  runtime: StackRuntime;
  /** false while the stage is off screen: stop rendering frames. */
  active: boolean;
  /** Phones / coarse pointers: lower DPR, no bloom, lighter geometry. */
  lowPower: boolean;
  isRtl: boolean;
  /** Narrow stage: the overlay shows labels for the active layer only. */
  compact: boolean;
  /** Called once, after the scene is built and a first frame rendered. */
  onReady?: () => void;
};

/**
 * The stack's WebGL scene. Lazy-loaded by StackScene when the stage nears the
 * viewport; this module is what pulls in three.js (shared with the walk).
 * Same canvas setup as the walk: DPR clamp, MSAA via the composer, bloom
 * only when not in low-power mode, no frames while off screen.
 */
export default function StackCanvas({
  runtime,
  active,
  lowPower,
  isRtl,
  compact,
  onReady,
}: StackCanvasProps) {
  // GL attributes are fixed at creation, so read lowPower once here.
  const [msaa] = useState(() => lowPower);
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, lowPower ? 1.5 : 1.75]}
      flat
      camera={{ fov: FOV, near: 0.1, far: 120, position: [0, 6, 20] }}
      gl={{
        antialias: msaa,
        alpha: false,
        stencil: false,
        powerPreference: "high-performance",
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Scene
        runtime={runtime}
        lowPower={lowPower}
        isRtl={isRtl}
        compact={compact}
        onReady={onReady}
      />
      {!lowPower && (
        <EffectComposer multisampling={4}>
          <Bloom
            mipmapBlur
            luminanceThreshold={1}
            luminanceSmoothing={0.08}
            intensity={0.85}
            radius={0.72}
          />
        </EffectComposer>
      )}
    </Canvas>
  );
}

type SceneProps = Omit<StackCanvasProps, "active">;

function Scene({ runtime, lowPower, isRtl, compact, onReady }: SceneProps) {
  // R3F's types resolve a different @types/three copy than ours, so pin the
  // handles we use to this module's three types.
  const gl = useThree((s) => s.gl) as unknown as THREE.WebGLRenderer;
  const scene = useThree((s) => s.scene) as unknown as THREE.Scene;
  const camera = useThree(
    (s) => s.camera,
  ) as unknown as THREE.PerspectiveCamera;
  const advance = useThree((s) => s.advance);

  useEffect(() => {
    scene.background = VOID;
    return () => {
      scene.background = null;
    };
  }, [scene]);

  // Built in an effect (not a memo) so StrictMode's mount → unmount → mount
  // builds, disposes and rebuilds cleanly.
  const [world, setWorld] = useState<StackWorld | null>(null);
  const worldRef = useRef<StackWorld | null>(null);
  useEffect(() => {
    const w = new StackWorld(lowPower);
    w.setBloom(!lowPower);
    w.sync(runtime.layout, runtime);
    worldRef.current = w;
    scene.add(w.group);
    setWorld(w);
    return () => {
      if (worldRef.current === w) worldRef.current = null;
      scene.remove(w.group);
      w.dispose();
    };
  }, [lowPower, runtime, scene]);

  const overlay = useMemo(() => new OverlayWriter(), []);
  useEffect(() => {
    overlay.reset();
    // Label widths are measured once; re-measure after the web fonts land.
    let live = true;
    document.fonts?.ready.then(() => live && overlay.reset());
    return () => {
      live = false;
    };
  }, [overlay, isRtl, compact]);

  // Ready, once: compile every program and render a frame while still off
  // screen (advance() renders even with frameloop "never").
  const readyFired = useRef(false);
  useEffect(() => {
    if (!world || readyFired.current) return;
    gl.compile(scene, camera);
    advance(performance.now() / 1000);
    readyFired.current = true;
    runtime.ready = true;
    onReady?.();
  }, [world, gl, scene, camera, advance, runtime, onReady]);

  const pose = useMemo<CameraPose>(
    () => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, distance: 11 }),
    [],
  );

  useFrame((state, delta) => {
    const w = worldRef.current;
    if (!w) return;
    const dt = Math.min(Math.max(delta, 0), 0.05);
    runtime.tick(dt);
    w.sync(runtime.layout, runtime);

    const cam = state.camera as unknown as THREE.PerspectiveCamera;
    const { width, height } = state.size;
    const intro =
      runtime.introAt < 0 ? 0 : easeOut3(runtime.introTime / INTRO.camera);
    cameraPose(
      {
        focus: runtime.focus,
        layerCount: runtime.layout.layerCount,
        time: runtime.orbit,
        progress: runtime.progress(),
        intro,
        aspect: width / Math.max(1, height),
      },
      pose,
    );
    cam.position.set(pose.x, pose.y, pose.z);
    cam.lookAt(pose.tx, pose.ty, pose.tz);
    cam.updateMatrixWorld();

    w.update(runtime, cam, pose.distance, dt);
    overlay.write(runtime, w, cam, width, height, isRtl, compact);
  });

  return null;
}
