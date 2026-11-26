import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { MediaLibrary } from "@/components/admin/media-library";
import { requireUser } from "@/lib/auth/guards";
import { listMedia, listMediaFolders } from "@/services/admin/content";
import { cloudinaryConfigured } from "@/services/admin/storage";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Media library" };

export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  await requireUser();
  const sp = await searchParams;
  const folder = first(sp.folder) ?? "all";
  const [items, folders] = await Promise.all([listMedia(folder), listMediaFolders()]);
  return (
    <>
      <PageHeader title="Media library" description="Upload and manage images used across products, builds and the brand." />
      <MediaLibrary items={items} folders={folders} activeFolder={folder} providerLabel={cloudinaryConfigured() ? "Cloudinary" : "Local"} />
    </>
  );
}
