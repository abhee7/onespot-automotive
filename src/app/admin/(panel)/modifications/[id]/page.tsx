import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/common";
import { ModificationForm } from "@/components/admin/modification-form";
import { requireUser } from "@/lib/auth/guards";
import { getModificationForEdit } from "@/services/admin/content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit modification" };

export default async function EditModificationPage({ params }: PageProps<"/admin/modifications/[id]">) {
  await requireUser();
  const { id } = await params;
  const mod = await getModificationForEdit(id);
  if (!mod) notFound();
  return (
    <>
      <PageHeader title={mod.title} description={`${mod.bikeMake} ${mod.bikeModel}`} />
      <ModificationForm key={mod.id} initial={mod} />
    </>
  );
}
