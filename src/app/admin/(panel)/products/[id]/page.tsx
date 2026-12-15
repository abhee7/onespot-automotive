import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/common";
import { ProductForm } from "@/components/admin/product-form";
import { PriceHistoryTable, ProvenanceCard } from "@/components/admin/product-info-cards";
import { PricingPanel, PublishPanel, VariantsEditor } from "@/components/admin/product-panels";
import { requireUser } from "@/lib/auth/guards";
import { getProductForEdit, getProductOptions, getProductPanels } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireUser();
  const { id } = await params;
  const [product, options, panels] = await Promise.all([getProductForEdit(id), getProductOptions(), getProductPanels(id)]);
  if (!product || !panels) notFound();
  return (
    <>
      <PageHeader title={product.name} description={`SKU ${product.sku}`} />
      <ProductForm
        key={product.id}
        initial={product}
        options={options}
        imageUpload={{ authorized: panels.authorizedImages, cloudinary: panels.cloudinary }}
        stockFromVariants={panels.variants.length > 0}
        panels={{
          top: <PublishPanel productId={id} status={panels.status} ok={panels.check.ok} missing={panels.check.missing} />,
          afterBasic: <VariantsEditor productId={id} variants={panels.variants} />,
          pricing: (
            <PricingPanel
              productId={id}
              price={panels.price}
              compareAtPrice={panels.compareAtPrice}
              purchaseCost={panels.purchaseCost}
              gstRatePercent={panels.gstRatePercent}
              priceApproved={panels.priceApproved}
              hasVariants={panels.variants.length > 0}
              source={panels.source ? { url: panels.source.url, name: panels.source.name, price: panels.source.price, compareAtPrice: panels.source.compareAtPrice } : null}
            />
          ),
          side: panels.source ? <ProvenanceCard source={panels.source} /> : undefined,
          bottom: <PriceHistoryTable rows={panels.priceHistory} />,
        }}
      />
    </>
  );
}
