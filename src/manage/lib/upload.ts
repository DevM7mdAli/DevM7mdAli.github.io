import imageCompression from "browser-image-compression";
import { uploadAssetFile } from "@/lib/supabase";

/** Folders inside the `portfolio-assets` bucket the CMS writes to. */
export type AssetFolder =
  | "projects"
  | "projects/showcase"
  | "companies"
  | "skills"
  | "resumes"
  | "assets";

/** `(file) => Promise<publicUrl>` — the contract ImageField depends on. */
export type Uploader = (file: File) => Promise<string>;

/**
 * Ready-made uploader for Supabase Storage. Wraps the existing
 * `uploadAssetFile` (same bucket, same error messages that name the fix).
 *
 *   <ImageField upload={storageUploader("projects")} … />
 */
export function storageUploader(folder: AssetFolder): Uploader {
  return (file) => uploadAssetFile(file, folder);
}

export type PrepareImageOptions = {
  /** Longest edge in px after resizing. Default 2400. */
  maxWidthOrHeight?: number;
  /** Target size in MB (the bucket rejects > 5 MB). Default 1.5. */
  maxSizeMB?: number;
  /** WebP quality 0–1. Default 0.84. */
  quality?: number;
  /** 0–100 while encoding. */
  onProgress?: (percent: number) => void;
};

/** Formats that are passed through untouched (vector / animated). */
const PASSTHROUGH = new Set(["image/svg+xml", "image/gif"]);

/**
 * Resize + re-encode a raster image as WebP in the browser before upload.
 * SVG and GIF are returned as-is. Runs on the main thread on purpose: the
 * library's worker mode fetches its own script from a public CDN.
 */
export async function prepareImage(file: File, opts: PrepareImageOptions = {}): Promise<File> {
  if (PASSTHROUGH.has(file.type) || !file.type.startsWith("image/")) return file;

  const blob = await imageCompression(file, {
    fileType: "image/webp",
    maxWidthOrHeight: opts.maxWidthOrHeight ?? 2400,
    maxSizeMB: opts.maxSizeMB ?? 1.5,
    initialQuality: opts.quality ?? 0.84,
    useWebWorker: false,
    onProgress: opts.onProgress,
  });

  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${base}.webp`, { type: "image/webp", lastModified: Date.now() });
}

/** Human-readable byte size, e.g. "1.4 MB". Wrapped in Unicode LTR
 *  isolates so "10 KB" doesn't reorder inside Arabic text. */
export function formatBytes(bytes: number): string {
  const v =
    bytes < 1024
      ? `${bytes} B`
      : bytes < 1024 * 1024
        ? `${Math.round(bytes / 1024)} KB`
        : `${Number((bytes / 1024 / 1024).toFixed(1))} MB`;
  return `\u2066${v}\u2069`;
}
