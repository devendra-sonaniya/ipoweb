"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { useAdminNews } from "./AdminNewsShell";

export type UploadedImage = { url: string; alt: string; publicId: string; width: number; height: number };
type Signature = { uploadUrl: string; apiKey: string; allowed_formats: string; folder: string; timestamp: number; signature: string; maxBytes: number };

const TYPES: Record<string, string[]> = { "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/webp": ["webp"] };
const DEFAULT_MAX = 5 * 1024 * 1024;
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Reads magic bytes so a renamed non-image file is rejected before upload. */
async function sniff(file: File) {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/**
 * Direct signed Cloudinary upload. Only the server-verified result is reported (onUploaded); a local
 * blob preview is never treated as the image URL. The parent merges it into its latest state, so
 * alt text typed during the upload is not lost.
 */
export function ImageUploader({ value, onUploaded, onRemove, onBusyChange, error }: {
  value: UploadedImage;
  onUploaded: (image: Omit<UploadedImage, "alt">) => void;
  onRemove: () => void;
  onBusyChange?: (busy: boolean) => void;
  error?: string;
}) {
  const { api } = useAdminNews();
  const input = useRef<HTMLInputElement>(null);
  const [localPreview, setLocalPreview] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [dragging, setDragging] = useState(false);
  const [maxBytes, setMaxBytes] = useState(DEFAULT_MAX);

  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview); }, [localPreview]);
  const setBusy = (busy: boolean) => onBusyChange?.(busy);

  async function validate(file: File, limit: number) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const declared = TYPES[file.type];
    if (!declared || !declared.includes(ext)) return "Only JPG, JPEG, PNG and WEBP files are allowed.";
    if (file.size > limit) return `File is ${mb(file.size)}. Maximum size is ${mb(limit)}.`;
    if ((await sniff(file)) !== file.type) return "File content is not a valid JPG, PNG or WEBP image.";
    return "";
  }

  async function upload(file: File) {
    setMessage("");
    const early = await validate(file, maxBytes);
    if (early) return setMessage(early);
    setLocalPreview(URL.createObjectURL(file));
    setProgress(0);
    setBusy(true);
    try {

    const signed = await api<Signature>("/api/admin/market-news/upload", { method: "POST", body: { action: "sign" } });
    if (!signed.ok) { setProgress(null); setLocalPreview(""); return setMessage(signed.message); }
    setMaxBytes(signed.data.maxBytes);
    const late = await validate(file, signed.data.maxBytes);
    if (late) { setProgress(null); setLocalPreview(""); return setMessage(late); }

    const form = new FormData();
    form.append("file", file);
    form.append("api_key", signed.data.apiKey);
    form.append("timestamp", String(signed.data.timestamp));
    form.append("signature", signed.data.signature);
    form.append("folder", signed.data.folder);
    form.append("allowed_formats", signed.data.allowed_formats);

    const uploaded = await new Promise<{ public_id?: string; error?: { message?: string } } | null>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", signed.data.uploadUrl);
      xhr.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 95)); };
      xhr.onload = () => { try { resolve(JSON.parse(xhr.responseText)); } catch { resolve(null); } };
      xhr.onerror = () => resolve(null);
      xhr.ontimeout = () => resolve(null);
      xhr.timeout = 120_000;
      xhr.send(form);
    });
    if (!uploaded?.public_id) {
      setProgress(null);
      setLocalPreview("");
      const reason = uploaded?.error?.message ?? "";
      return setMessage(/invalid signature/i.test(reason)
        ? "Cloudinary rejected the upload signature: the server's CLOUDINARY_API_SECRET does not match CLOUDINARY_API_KEY for this cloud. Copy both from the same Cloudinary API key and restart the server."
        : reason ? `Upload rejected: ${reason.split("\n")[0]}` : "Upload failed. Check your connection and try again.");
    }

    const verified = await api<Omit<UploadedImage, "alt">>("/api/admin/market-news/upload", { method: "POST", body: { action: "verify", publicId: uploaded.public_id } });
    setProgress(null);
    if (!verified.ok) { setLocalPreview(""); return setMessage(verified.message); }
    if (!/^https:\/\//.test(verified.data.url)) { setLocalPreview(""); return setMessage("Upload failed: no image URL was returned."); }
    onUploaded(verified.data);
    setLocalPreview("");
    setMessage("Image uploaded.");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void upload(file);
  }

  const preview = localPreview || value.url;
  const busy = progress !== null;
  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-2xl border-2 border-dashed p-4 transition ${dragging ? "border-emerald-700 bg-emerald-50" : error ? "border-rose-400 bg-rose-50/40" : "border-neutral-300 bg-[#fff]"}`}
      >
        {preview ? (
          <div className="relative aspect-video overflow-hidden rounded-xl bg-neutral-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob previews cannot use next/image */}
            <img src={preview} alt={value.alt || "Featured image preview"} className={`h-full w-full object-cover ${busy ? "opacity-60" : ""}`} />
          </div>
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl bg-neutral-50 text-center text-sm text-neutral-500">
            <span className="text-3xl" aria-hidden="true">🖼️</span>
            <span><strong className="text-neutral-800">Drag &amp; drop</strong> an image here</span>
            <span>JPG, JPEG, PNG or WEBP · max {mb(maxBytes)} · 16:9 recommended</span>
          </div>
        )}
        {busy ? (
          <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <div className="h-2 overflow-hidden rounded-full bg-neutral-200"><div className="h-full rounded-full bg-emerald-700 transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-1 text-xs text-neutral-600">{progress! < 95 ? `Uploading… ${progress}%` : "Verifying image…"}</p>
          </div>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900 disabled:opacity-50">
            {value.url ? "Replace Image" : "Browse Files"}
          </button>
          {value.url ? <button type="button" disabled={busy} onClick={() => { onRemove(); setMessage("Image removed. Upload a new image before publishing."); }} className="rounded-full border border-neutral-300 px-4 py-2 text-sm font-bold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50">Remove Image</button> : null}
        </div>
        <input ref={input} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
      </div>
      {message ? <p role="status" className={`mt-2 text-sm font-semibold ${message === "Image uploaded." ? "text-emerald-800" : "text-rose-700"}`}>{message}</p> : null}
      {error ? <p className="mt-1 text-sm font-semibold text-rose-700">{error}</p> : null}
    </div>
  );
}
