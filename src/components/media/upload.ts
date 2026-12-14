"use client";

import { ApiError } from "@/lib/api-client";

export interface UploadedMedia {
  id: string;
  filename: string;
  contentType: string;
  size: number;
}

const ACCEPTED = ["image/png", "image/jpeg", "image/gif", "image/webp"];
export const IMAGE_ACCEPT = ACCEPTED.join(",");
const MAX_SIDE = 1600;
const KEEP_BELOW = 900 * 1024;

/** Shrinks big photos in the browser (keeps small PNG diagrams as they are). */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  if (typeof createImageBitmap !== "function") return file;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= KEEP_BELOW) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const type = file.type === "image/png" && file.size <= 2 * KEEP_BELOW ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  return blob && blob.size < file.size ? blob : file;
}

/** Uploads one picture for a drill (coach only). */
export async function uploadImage(file: File): Promise<UploadedMedia> {
  if (!ACCEPTED.includes(file.type)) throw new ApiError(400, "bad_type", `“${file.name}” is not a PNG, JPEG, GIF or WebP picture.`);
  const body = await shrink(file);
  let res: Response;
  try {
    res = await fetch(`/api/media?name=${encodeURIComponent(file.name)}`, { method: "POST", body, headers: { "Content-Type": body.type || file.type }, credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new ApiError(0, "network", "You appear to be offline — the picture was not uploaded.");
  }
  const data = (await res.json().catch(() => null)) as { media?: UploadedMedia; error?: { code?: string; message?: string } } | null;
  if (!res.ok || !data?.media) throw new ApiError(res.status, data?.error?.code ?? "error", data?.error?.message ?? `Upload failed (${res.status}).`);
  return data.media;
}

export const mediaUrl = (id: string) => `/api/media/${id}`;
