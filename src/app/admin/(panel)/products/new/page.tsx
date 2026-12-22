import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { ProductForm } from "@/components/admin/product-form";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { getProductOptions } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  const user = await requirePermission("products.edit");
  const options = await getProductOptions();
  return (
    <>
      <PageHeader title="New product" description="Add a product to the catalogue." />
      <ProductForm
        options={options}
        rights={{ content: can(user.role, "products.content"), edit: true, stock: can(user.role, "inventory.edit"), publish: can(user.role, "products.publish"), locked: false, verify: can(user.role, "catalogue.edit") }}
      />
    </>
  );
}