"use client";

import { MAX_PHOTO_BYTES, MAX_VIDEO_BYTES } from "@/lib/complaints/rules";

// Browser side of evidence uploads. Photos are re-drawn as JPEG first: smaller (Vercel accepts at most 4.5 MB per
// request) and without camera details or GPS position. Videos go straight to Cloudinary with a one-file signature.

const LONG_EDGE = [2560, 1920, 1440];

async function toJpeg(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`${file.name}: this photo format could not be read. Please use a JPEG or PNG photo.`);
  }
  try {
    for (const edge of LONG_EDGE) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
    }
  } finally {
    bitmap.close();
  }
  throw new Error(`${file.name}: the photo is too large even after resizing.`);
}

/** An upload refusal that trying again will not fix (a limit reached, a file too large). */
export class FinalUploadError extends Error {}

const refusal = (name: string, status: number, message: string) => (status === 409 || status === 413 || status === 415 ? new FinalUploadError(`: ${message}`) : new Error(`: ${message}`));

async function errorOf(res: Response): Promise<string> {
  try {
    return ((await res.json()) as { error?: string }).error ?? "Upload failed.";
  } catch {
    return "Upload failed.";
  }
}

export async function uploadPhoto(file: File, pass: string, index: number): Promise<void> {
  const blob = await toJpeg(file);
  const form = new FormData();
  form.append("file", new File([blob], `photo-${index + 1}.jpg`, { type: "image/jpeg" }));
  const res = await fetch("/api/order-support/photo", { method: "POST", headers: { Authorization: `Bearer ${pass}` }, body: form });
  if (!res.ok) throw refusal(file.name, res.status, await errorOf(res));
}

type Ticket = { url: string; fields: Record<string, string>; publicId: string };

export async function uploadVideo(file: File, pass: string, onProgress: (pct: number) => void): Promise<void> {
  if (!file.type.startsWith("video/")) throw new Error(`${file.name}: please choose a video file (MP4, MOV or WebM).`);
  if (file.size > MAX_VIDEO_BYTES) throw new Error(`${file.name}: the video is larger than ${MAX_VIDEO_BYTES / 1024 / 1024} MB. Please send a shorter clip.`);
  const call = (body: object) =>
    fetch("/api/order-support/video", { method: "POST", headers: { Authorization: `Bearer ${pass}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const t = await call({ step: "ticket" });
  if (!t.ok) throw refusal(file.name, t.status, await errorOf(t));
  const ticket = (await t.json()) as Ticket;

  await new Promise<void>((resolve, reject) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(ticket.fields)) form.append(k, v);
    form.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", ticket.url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`${file.name}: the video could not be uploaded. Check its format (MP4, MOV or WebM).`)));
    xhr.onerror = () => reject(new Error(`${file.name}: the upload was interrupted. Please try again.`));
    xhr.send(form);
  });

  const c = await call({ step: "confirm", publicId: ticket.publicId });
  if (!c.ok) throw refusal(file.name, c.status, await errorOf(c));
}
