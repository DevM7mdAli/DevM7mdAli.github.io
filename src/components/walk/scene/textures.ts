import * as THREE from "three";
import type { WalkStation } from "../types";

export type StationTexture = { texture: THREE.Texture; aspect: number; fallback: boolean };

function monogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((w) => Array.from(w)[0] ?? "");
  return (letters.join("") || "•").toUpperCase();
}

function displayFont(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
  return v || "system-ui, sans-serif";
}

/** A monogram card in the station colour, for a missing or broken image. */
export function createFallbackTexture(station: WalkStation): StationTexture {
  const w = 1280;
  const h = 800;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const color = new THREE.Color(station.color);
  const css = `#${color.getHexString()}`;

  ctx.fillStyle = "#0c0d10";
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.72, h * 0.18, 0, w * 0.72, h * 0.18, w * 0.95);
  glow.addColorStop(0, css);
  glow.addColorStop(1, "rgba(12,13,16,0)");
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  // Faint grid, echoing the floor.
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  const font = displayFont();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 300px ${font}`;
  ctx.fillText(monogram(station.title), 88, h - 210);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `500 44px ${font}`;
  ctx.fillText(station.title, 96, h - 110, w - 192);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, aspect: w / h, fallback: true };
}

/**
 * Load every station's screenshot. Resolves per station (never rejects):
 * a failed or missing image becomes a monogram card. Call `cancel` on
 * unmount; anything that lands after that is disposed on arrival.
 */
export function loadStationTextures(
  stations: WalkStation[],
  anisotropy: number,
  onEach: (index: number, result: StationTexture) => void,
): { done: Promise<void>; cancel: () => void } {
  let cancelled = false;
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");

  const deliver = (i: number, result: StationTexture) => {
    if (cancelled) {
      result.texture.dispose();
      return;
    }
    onEach(i, result);
  };

  const jobs = stations.map(
    (station, i) =>
      new Promise<void>((resolve) => {
        const fallback = () => {
          // Wait for webfonts so the monogram uses the display face.
          const ready = document.fonts?.ready ?? Promise.resolve();
          ready
            .catch(() => undefined)
            .then(() => {
              if (!cancelled) deliver(i, createFallbackTexture(station));
              resolve();
            });
        };
        if (!station.imageUrl) return fallback();
        loader.load(
          station.imageUrl,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = anisotropy;
            const img = texture.image as HTMLImageElement;
            const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 16 / 10;
            deliver(i, { texture, aspect, fallback: false });
            resolve();
          },
          undefined,
          () => fallback(),
        );
      }),
  );

  return {
    done: Promise.all(jobs).then(() => undefined),
    cancel: () => {
      cancelled = true;
    },
  };
}
