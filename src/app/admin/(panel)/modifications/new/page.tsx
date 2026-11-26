import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { ModificationForm } from "@/components/admin/modification-form";
import { requireUser } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New modification" };

export default async function NewModificationPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="New modification" description="Add a showcase build." />
      <ModificationForm />
    </>
  );
}
