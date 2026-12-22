import type { Metadata } from "next";
import { CategoriesManager } from "@/components/admin/categories-manager";
import { PageHeader } from "@/components/admin/common";
import { requirePermission } from "@/lib/auth/guards";
import { listCategories } from "@/services/admin/taxonomy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requirePermission("taxonomy.edit");
  const items = await listCategories();
  return (
    <>
      <PageHeader title="Categories" description="Group products on the storefront. A main category can have subcategories; its page also shows their products. Categories with products or subcategories cannot be deleted." />
      <CategoriesManager items={items} />
    </>
  );
}
