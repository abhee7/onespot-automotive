import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/common";
import { ProductForm } from "@/components/admin/product-form";
import { requireUser } from "@/lib/auth/guards";
import { getProductForEdit, getProductOptions } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireUser();
  const { id } = await params;
  const [product, options] = await Promise.all([getProductForEdit(id), getProductOptions()]);
  if (!product) notFound();
  return (
    <>
      <PageHeader title={product.name} description={`SKU ${product.sku}`} />
      <ProductForm key={product.id} initial={product} options={options} />
    </>
  );
}
