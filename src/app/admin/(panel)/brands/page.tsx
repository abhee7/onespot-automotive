import type { Metadata } from "next";
import { BrandsManager } from "@/components/admin/brands-manager";
import { PageHeader } from "@/components/admin/common";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { listBrands } from "@/services/admin/taxonomy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brands" };

export default async function BrandsPage() {
  const user = await requirePermission("taxonomy.edit");
  const items = await listBrands();
  return (
    <>
      <PageHeader title="Brands" description="“Brands we deal in” with a logo appear on the homepage and /brands (by display order). Sample brands are fictional and only used by demo products." />
      <BrandsManager items={items} canDelete={can(user.role, "products.delete")} />
    </>
  );
}
