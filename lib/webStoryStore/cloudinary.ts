import "server-only";
import { cloudinaryConfig, ImageStorageError, newsImageMaxBytes, signCloudinaryParams } from "@/lib/marketNews/cloudinary";
import { IMAGE_RULES, UPLOAD_FOLDERS, type UploadKind } from "./storyTypes";

/**
 * Cloudinary storage for Web Story images (slide backgrounds uploaded by admins, generated posters),
 * using the same account and signing as Market News but a separate folder.
 */
export const STORY_IMAGE_FOLDER = "ipoweb/web-stories";
const PUBLIC_ID = /^ipoweb\/web-stories\/[A-Za-z0-9_/-]{1,160}$/;
const STORED_FORMATS = new Set(["jpg", "jpeg", "png", "webp"]);

function requireConfig() {
  const config = cloudinaryConfig();
  if (!config) throw new ImageStorageError("Image storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the server.", 503);
  return config;
}

export function isOwnStoryImageURL(url: string, cloudName = cloudinaryConfig()?.cloudName) {
  if (!cloudName) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "res.cloudinary.com" && u.pathname.startsWith(`/${cloudName}/image/upload/`) && u.pathname.includes(`/${STORY_IMAGE_FOLDER}/`) && !u.pathname.includes("..");
  } catch { return false; }
}

/** Short-lived signature for a direct browser upload into the folder of one story kind (Cloudinary assigns a unique id). */
export function createStoryUploadSignature(now = Date.now(), kind: UploadKind = "background") {
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const params = { allowed_formats: "jpg,jpeg,png,webp", folder: UPLOAD_FOLDERS[kind], timestamp: Math.floor(now / 1000) };
  return { uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, apiKey, ...params, signature: signCloudinaryParams(params, apiSecret), maxBytes: newsImageMaxBytes() };
}

async function destroy(publicId: string) {
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const body = new URLSearchParams({ public_id: publicId, timestamp: String(params.timestamp), api_key: apiKey, signature: signCloudinaryParams(params, apiSecret) });
  await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method: "POST", body, signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
}
export const destroyStoryImage = (publicId: string) => (PUBLIC_ID.test(publicId) ? destroy(publicId) : Promise.resolve());

/**
 * Server check of an uploaded image: Cloudinary decoded the file, so format/size/dimensions are the real image
 * content (not the browser's claim). An upload that fails the check is removed again (it was never used).
 * IPO backgrounds: at least 720×1280. Manual/News images: at least 720px on the short side (any aspect ratio;
 * non-9:16 images get Fit/Crop options and a warning in the quality gate).
 */
export async function verifyStoryUpload(publicId: string, kind: UploadKind = "background") {
  if (!PUBLIC_ID.test(publicId) || !publicId.startsWith(`${UPLOAD_FOLDERS[kind]}/`)) throw new ImageStorageError("Invalid uploaded image id.");
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const path = publicId.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload/${path}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}` }, cache: "no-store", signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response?.ok) throw new ImageStorageError("Uploaded image could not be verified. Try uploading again.", 502);
  const asset = await response.json() as { format?: string; bytes?: number; width?: number; height?: number; secure_url?: string };
  const problem = uploadProblem(asset, kind, cloudName);
  if (problem) { await destroy(publicId); throw new ImageStorageError(problem, 422); }
  return { url: asset.secure_url!, publicId, width: asset.width ?? 0, height: asset.height ?? 0 };
}

/** The verification rules (pure; tested without Cloudinary). */
export function uploadProblem(asset: { format?: string; bytes?: number; width?: number; height?: number; secure_url?: string }, kind: UploadKind, cloudName: string, maxBytes = newsImageMaxBytes()) {
  const w = asset.width ?? 0, h = asset.height ?? 0;
  return !asset.format || !STORED_FORMATS.has(asset.format.toLowerCase()) ? "Only JPG, PNG and WEBP images are allowed."
    : !asset.bytes || asset.bytes > maxBytes ? `Image is too large (maximum ${Math.round(maxBytes / 1048576)} MB).`
    : !asset.secure_url || !isOwnStoryImageURL(asset.secure_url, cloudName) ? "Uploaded image location is invalid."
    : kind === "background" ? (w < 720 || h < 1280 ? "Backgrounds must be at least 720×1280 px (portrait 9:16)." : "")
    : Math.min(w, h) < IMAGE_RULES.minShortSide ? `Image is too small (${w}×${h}). At least ${IMAGE_RULES.minShortSide}px on the short side is required; 1080×1920 is recommended.`
    : w * h > 50_000_000 ? "Image has too many pixels (over 50 megapixels)." : "";
}

/** Uploads a generated poster (JPEG bytes) and returns its HTTPS URL. */
export async function uploadStoryPoster(jpeg: Buffer, slug: string, now = Date.now()) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new ImageStorageError("Invalid story slug.");
  const { cloudName, apiKey, apiSecret } = requireConfig();
  const params = { folder: `${STORY_IMAGE_FOLDER}/posters`, public_id: `${slug}-${now}`, timestamp: Math.floor(now / 1000) };
  const form = new FormData();
  form.set("file", `data:image/jpeg;base64,${jpeg.toString("base64")}`);
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  form.set("api_key", apiKey);
  form.set("signature", signCloudinaryParams(params, apiSecret));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) }).catch(() => null);
  const data = response?.ok ? await response.json() as { secure_url?: string; public_id?: string } : null;
  if (!data?.secure_url || !data.public_id || !isOwnStoryImageURL(data.secure_url, cloudName)) throw new ImageStorageError("The story poster could not be uploaded. Try publishing again.", 502);
  return { url: data.secure_url, publicId: data.public_id };
}
