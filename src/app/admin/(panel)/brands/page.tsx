import type { Metadata } from "next";
import { BrandsManager } from "@/components/admin/brands-manager";
import { PageHeader } from "@/components/admin/common";
import { requireUser } from "@/lib/auth/guards";
import { listBrands } from "@/services/admin/taxonomy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brands" };

export default async function BrandsPage() {
  await requireUser();
  const items = await listBrands();
  return (
    <>
      <PageHeader title="Brands" description="Sample brands are fictional and are not verified partnerships." />
      <BrandsManager items={items} />
    </>
  );
}
