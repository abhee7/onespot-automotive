// Cloudinary delivery URL helper for thumbnails (f_auto,q_auto,w_...). Pure; no SDK.
export type ImageTransform = string | { width?: number; height?: number; crop?: "fill" | "fit" | "limit" | "scale" };

export function imageUrlFor(publicId: string, transform: ImageTransform = { width: 400 }, cloudName = (process.env.CLOUDINARY_CLOUD_NAME ?? "").trim().replace(/^["']|["']$/g, "")): string {
  if (!cloudName) return "";
  let t: string;
  if (typeof transform === "string") t = transform;
  else {
    const parts = ["f_auto", "q_auto"];
    if (transform.width) parts.push(`w_${Math.round(transform.width)}`);
    if (transform.height) parts.push(`h_${Math.round(transform.height)}`);
    if (transform.crop) parts.push(`c_${transform.crop}`);
    t = parts.join(",");
  }
  return `https://res.cloudinary.com/${cloudName}/image/upload/${t}/${publicId}`;
}
