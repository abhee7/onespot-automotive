import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { ProductForm } from "@/components/admin/product-form";
import { requireUser } from "@/lib/auth/guards";
import { getProductOptions } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  await requireUser();
  const options = await getProductOptions();
  return (
    <>
      <PageHeader title="New product" description="Add a product to the catalogue." />
      <ProductForm options={options} />
    </>
  );
}
