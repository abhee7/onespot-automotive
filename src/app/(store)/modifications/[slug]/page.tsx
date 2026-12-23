import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuildDetail } from "@/components/modifications/build-detail";
import { imageUrl } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";
import { getModificationBySlug, getModifications } from "@/services/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/modifications/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const mod = await getModificationBySlug(slug);
  if (!mod) return { title: "Build not found" };
  return {
    title: `${mod.title} — ${mod.bikeMake} ${mod.bikeModel}`,
    description: mod.summary,
    openGraph: {
      title: mod.title,
      description: mod.summary,
      url: absoluteUrl(`/modifications/${mod.slug}`),
      images: [imageUrl(mod.coverImage, 1200)],
    },
  };
}

export default async function ModificationPage({ params }: PageProps<"/modifications/[slug]">) {
  const { slug } = await params;
  const [mod, all, settings] = await Promise.all([getModificationBySlug(slug), getModifications(), getStoreSettings()]);
  if (!mod) notFound();

  const i = all.findIndex((m) => m.slug === slug);
  const prev = all.length > 1 ? all[(i - 1 + all.length) % all.length] : null;
  const next = all.length > 1 ? all[(i + 1) % all.length] : null;

  return <BuildDetail mod={mod} prev={prev} next={next} whatsappNumber={settings.whatsappNumber} />;
}
