import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUserForApi } from "@/lib/auth/guards";
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, MEDIA_FOLDERS, cloudinaryConfigured, sniffMatches, storeImage } from "@/services/admin/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { user, status } = await getUserForApi(["ADMIN", "STAFF"]);
  if (!user) return NextResponse.json({ error: status === 401 ? "Unauthorized" : "Forbidden" }, { status });

  // Serverless hosts (Vercel) have a read-only filesystem: local uploads can't persist there.
  if (process.env.VERCEL && !cloudinaryConfigured()) {
    return NextResponse.json(
      { error: "Image uploads need Cloudinary on this host. Add the CLOUDINARY_* settings, or paste an image URL instead." },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided." }, { status: 400 });
  if (!(file.type in ALLOWED_MIME)) {
    return NextResponse.json({ error: "Only JPEG, PNG, WebP or AVIF images are allowed." }, { status: 415 });
  }
  if (file.size === 0) return NextResponse.json({ error: "The file is empty." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "File is larger than 5 MB." }, { status: 413 });

  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffMatches(buf, file.type)) {
    return NextResponse.json({ error: "File contents do not match the image type." }, { status: 415 });
  }

  const folderRaw = String(form.get("folder") ?? "general");
  const folder = (MEDIA_FOLDERS as readonly string[]).includes(folderRaw) ? folderRaw : "general";
  const alt = String(form.get("alt") ?? "").trim().slice(0, 200) || null;

  try {
    const stored = await storeImage(buf, file.type, folder);
    const asset = await db.mediaAsset.create({
      data: {
        url: stored.url,
        publicId: stored.publicId,
        provider: stored.provider,
        alt,
        folder,
        width: stored.width,
        height: stored.height,
        bytes: stored.bytes,
      },
    });
    return NextResponse.json({ id: asset.id, url: asset.url });
  } catch {
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
