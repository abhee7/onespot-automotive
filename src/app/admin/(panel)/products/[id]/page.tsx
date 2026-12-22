import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/common";
import { ProductForm } from "@/components/admin/product-form";
import { PriceHistoryTable, ProvenanceCard } from "@/components/admin/product-info-cards";
import { PricingPanel, PublishPanel, VariantsEditor } from "@/components/admin/product-panels";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { getProductForEdit, getProductOptions, getProductPanels } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  const user = await requirePermission("products.view");
  const { id } = await params;
  const approver = can(user.role, "catalogue.approve");
  const [product, options, panels, listing] = await Promise.all([
    getProductForEdit(id),
    getProductOptions(),
    getProductPanels(id, { showCost: approver }),
    db.performanceFitment.findFirst({ where: { listingProductId: id }, select: { id: true } }),
  ]);
  if (!product || !panels) notFound();

  // Controls the server would refuse are disabled; PowerTRONIC and FuelX listings follow their record and need an approver.
  const locked = !!listing && !approver;
  const rights = {
    content: can(user.role, "products.content"),
    edit: can(user.role, "products.edit"),
    stock: can(user.role, "inventory.edit"),
    publish: can(user.role, "products.publish"),
    locked,
    verify: approver,
  };
  const canPrice = can(user.role, "products.price") && !locked;

  return (
    <>
      <PageHeader title={product.name} description={`SKU ${product.sku}`} />
      <ProductForm
        key={product.id}
        initial={product}
        options={options}
        rights={rights}
        imageUpload={{ authorized: panels.authorizedImages, cloudinary: panels.cloudinary }}
        stockFromVariants={panels.variants.length > 0}
        panels={{
          top: <PublishPanel productId={id} status={panels.status} ok={panels.check.ok} missing={panels.check.missing} canPublish={rights.publish && !locked} />,
          afterBasic: <VariantsEditor productId={id} variants={panels.variants} rights={{ edit: rights.edit && !locked, price: canPrice, stock: rights.stock }} />,
          pricing: (
            <PricingPanel
              productId={id}
              price={panels.price}
              compareAtPrice={panels.compareAtPrice}
              purchaseCost={panels.purchaseCost ?? null}
              gstRatePercent={panels.gstRatePercent}
              priceApproved={panels.priceApproved}
              hasVariants={panels.variants.length > 0}
              canPrice={canPrice}
              canApprove={approver}
              showCost={approver}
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
