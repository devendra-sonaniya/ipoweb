import "server-only";
import { createHash } from "node:crypto";

/**
 * Cloudinary storage for Market News images. The browser uploads the file directly
 * to Cloudinary using a short-lived server signature (avoids Vercel's 4.5 MB body
 * limit); the server then verifies the stored asset's real format and size.
 * Required env: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
 * Optional: NEWS_IMAGE_MAX_MB (default 5).
 */
export const NEWS_IMAGE_FOLDER = "ipoweb/market-news";
const ALLOWED_UPLOAD_FORMATS = "jpg,jpeg,png,webp";
const STORED_FORMATS = new Set(["jpg", "jpeg", "png", "webp"]);
const PUBLIC_ID = /^ipoweb\/market-news\/[A-Za-z0-9_-]{1,120}$/;

export class ImageStorageError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function newsImageMaxBytes() {
  const mb = Number(process.env.NEWS_IMAGE_MAX_MB);
  return Math.round((Number.isFinite(mb) && mb > 0 && mb <= 20 ? mb : 5) * 1024 * 1024);
}

export function cloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret || !/^[a-z0-9_-]+$/i.test(cloudName)) return null;
  return { cloudName, apiKey, apiSecret };
}

function requireConfig() {
  const config = cloudinaryConfig();
  if (!config) throw new ImageStorageError("Image storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the server.", 503);
  return config;
}

/** Cloudinary signature: sorted "key=value" pairs joined by "&", then the secret, SHA-1 hex. */
export function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string) {
  const payload = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join("&");
  return createHash("sha1").update(payload + apiSecret).digest("hex");
}

export function createUploadSignature(now = Date.now()) {
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const params = { allowed_formats: ALLOWED_UPLOAD_FORMATS, folder: NEWS_IMAGE_FOLDER, timestamp: Math.floor(now / 1000) };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    apiKey,
    ...params,
    signature: signCloudinaryParams(params, apiSecret),
    maxBytes: newsImageMaxBytes(),
  };
}

export function isOwnNewsImageURL(url: string, cloudName = cloudinaryConfig()?.cloudName) {
  if (!cloudName) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.startsWith(`/${cloudName}/image/upload/`) && parsed.pathname.includes(`/${NEWS_IMAGE_FOLDER}/`);
  } catch { return false; }
}

async function destroyImage(publicId: string) {
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: apiKey, signature: signCloudinaryParams(params, apiSecret) });
  await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method: "POST", body, signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
}

/** Server-side validation of an uploaded asset; invalid uploads are deleted. */
export async function verifyUploadedImage(publicId: string) {
  if (!PUBLIC_ID.test(publicId)) throw new ImageStorageError("Invalid uploaded image id.");
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const path = publicId.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload/${path}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}` },
    cache: "no-store", signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response?.ok) throw new ImageStorageError("Uploaded image could not be verified. Try uploading again.", 502);
  const asset = await response.json() as { format?: string; bytes?: number; width?: number; height?: number; secure_url?: string };
  const maxBytes = newsImageMaxBytes();
  const problem = !asset.format || !STORED_FORMATS.has(asset.format.toLowerCase()) ? "Only JPG, JPEG, PNG and WEBP images are allowed."
    : !asset.bytes || asset.bytes > maxBytes ? `Image must be at most ${(maxBytes / 1024 / 1024).toFixed(1)} MB.`
    : !asset.secure_url || !isOwnNewsImageURL(asset.secure_url, cloudName) ? "Uploaded image location is invalid." : "";
  if (problem) {
    await destroyImage(publicId);
    throw new ImageStorageError(problem, 422);
  }
  return { url: asset.secure_url!, publicId, width: asset.width ?? 0, height: asset.height ?? 0 };
}
