import type { Metadata } from "next";
import { CategoriesManager } from "@/components/admin/categories-manager";
import { PageHeader } from "@/components/admin/common";
import { requireUser } from "@/lib/auth/guards";
import { listCategories } from "@/services/admin/taxonomy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requireUser();
  const items = await listCategories();
  return (
    <>
      <PageHeader title="Categories" description="Group products on the storefront. Categories with products cannot be deleted." />
      <CategoriesManager items={items} />
    </>
  );
}
