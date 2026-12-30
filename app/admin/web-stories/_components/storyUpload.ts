"use client";

import { assessImage, IMAGE_RULES, type StoryImage, type UploadKind } from "@/lib/webStoryStore/storyTypes";
import type { ApiResult } from "./StoriesShell";

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<ApiResult<T>>;
type Signature = { uploadUrl: string; apiKey: string; allowed_formats: string; folder: string; timestamp: number; signature: string; maxBytes: number };
export type UploadOutcome = { ok: true; image: StoryImage; warning: string | null } | { ok: false; message: string };

/** Reads real pixel dimensions in the browser (a file that cannot be decoded is not an image). */
function dimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

/** Direct signed upload with progress (XMLHttpRequest: fetch has no upload progress). */
function send(sig: Signature, file: File, onProgress: (pct: number) => void): Promise<{ public_id?: string } | null> {
  return new Promise((resolve) => {
    const fd = new FormData();
    fd.set("file", file); fd.set("api_key", sig.apiKey); fd.set("allowed_formats", sig.allowed_formats);
    fd.set("folder", sig.folder); fd.set("timestamp", String(sig.timestamp)); fd.set("signature", sig.signature);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sig.uploadUrl);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => { try { resolve(xhr.status >= 200 && xhr.status < 300 ? JSON.parse(xhr.responseText) : null); } catch { resolve(null); } };
    xhr.onerror = () => resolve(null);
    xhr.ontimeout = () => resolve(null);
    xhr.timeout = 120_000;
    xhr.send(fd);
  });
}

/**
 * Checks the file in the browser (type, size, decodable, minimum resolution), uploads it to the story folder in
 * Cloudinary and has the server verify the stored image. Images are never cropped here: "Fit" (whole image)
 * is the default for non-9:16 images; the editor may switch to "Crop".
 */
export async function uploadStoryImage(api: Api, kind: Exclude<UploadKind, "background">, file: File, storyId: string, onProgress: (pct: number) => void): Promise<UploadOutcome> {
  if (!(IMAGE_RULES.mimeTypes as readonly string[]).includes(file.type)) return { ok: false, message: `${file.name}: only JPG, PNG and WebP images are allowed.` };
  const sign = await api<Signature>("/api/admin/web-stories/upload", { method: "POST", body: { action: "sign", kind } });
  if (!sign.ok) return { ok: false, message: sign.message };
  if (file.size > sign.data.maxBytes) return { ok: false, message: `${file.name}: too large (${(file.size / 1048576).toFixed(1)} MB; maximum ${Math.round(sign.data.maxBytes / 1048576)} MB).` };
  const dim = await dimensions(file);
  if (!dim) return { ok: false, message: `${file.name}: the file could not be read as an image.` };
  const a = assessImage(dim.width, dim.height);
  if (a.lowResolution) return { ok: false, message: `${file.name}: ${a.message}` };
  const up = await send(sign.data, file, onProgress);
  if (!up?.public_id) return { ok: false, message: `${file.name}: upload failed. Check your connection and try again.` };
  const verify = await api<{ url: string; publicId: string; width: number; height: number }>("/api/admin/web-stories/upload", { method: "POST", body: { action: "verify", kind, publicId: up.public_id, storyId } });
  if (!verify.ok) return { ok: false, message: `${file.name}: ${verify.message}` };
  const v = verify.data;
  const check = assessImage(v.width, v.height);
  return { ok: true, image: { url: v.url, publicId: v.publicId, width: v.width, height: v.height, fit: check.isPortrait916 ? "cover" : "contain", alt: null }, warning: check.message ? `${file.name}: ${check.message}` : null };
}

/** Thumbnail (Cloudinary display version; the original is unchanged). */
export const thumbUrl = (url: string, w = 216, h = 384) => url.replace(/\/image\/upload\//, `/image/upload/c_fill,g_auto,w_${w},h_${h},q_auto/`);
export const fitPreviewUrl = (img: StoryImage) => img.url.replace(/\/image\/upload\//, img.fit === "cover" ? "/image/upload/c_fill,g_auto,w_540,h_960,q_auto/" : "/image/upload/c_limit,w_540,h_960,q_auto/");
