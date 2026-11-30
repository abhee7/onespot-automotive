import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader, Pagination, TableCard } from "@/components/admin/common";
import { ProductsTable } from "@/components/admin/products-table";
import { BikeFilter } from "@/components/admin/bike-filter";
import { FilterBar } from "@/components/admin/filter-bar";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/guards";
import { listBikeFilterOptions } from "@/services/admin/motorcycles";
import { getProductOptions, listProducts } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const user = await requireUser();
  const sp = await searchParams;
  const [{ items, page, pageCount, total }, options, bikeBrands] = await Promise.all([listProducts(sp), getProductOptions(), listBikeFilterOptions()]);

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage the catalogue. Only Published products with an approved price appear on the storefront."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/catalogue">Catalogue import</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/motorcycles">Motorcycles</Link>
            </Button>
            <Button asChild variant="brand" size="sm">
              <Link href="/admin/products/new">
                <Plus /> New product
              </Link>
            </Button>
          </>
        }
      />
      <FilterBar
        searchPlaceholder="Search name, SKU or slug…"
        filters={[
          { name: "category", label: "Category", options: options.categories.map((c) => ({ value: c.id, label: c.name })) },
          { name: "brand", label: "Brand", options: [{ value: "none", label: "No brand" }, ...options.brands.map((b) => ({ value: b.id, label: b.name }))] },
          { name: "status", label: "Status", options: [{ value: "DRAFT", label: "Draft" }, { value: "NEEDS_REVIEW", label: "Needs review" }, { value: "PUBLISHED", label: "Published" }, { value: "ARCHIVED", label: "Archived" }, { value: "active", label: "Active (visible flag)" }, { value: "inactive", label: "Inactive (hidden flag)" }] },
          { name: "source", label: "Source", options: [{ value: "imported", label: "Red Rooster (imported)" }, { value: "manual", label: "Manual" }] },
          { name: "stock", label: "Stock", options: [{ value: "in", label: "In stock" }, { value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" }] },
        ]}
      />
      <BikeFilter brands={bikeBrands} />
      <ProductsTable
        isAdmin={user.role === "ADMIN"}
        rows={items.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          brand: p.brand?.name ?? null,
          category: p.category.name,
          fitment: p._count.compatibility,
          variants: p._count.variants,
          price: p.price,
          compareAtPrice: p.compareAtPrice,
          priceApproved: p.priceApproved,
          stock: p.stock,
          lowStockThreshold: p.lowStockThreshold,
          isActive: p.isActive,
          status: p.status,
          source: p.sourceName,
          image: p.images[0]?.url ?? null,
          imageAlt: p.images[0]?.alt ?? "",
        }))}
      />
      <TableCard>
        <Pagination basePath="/admin/products" params={sp} page={page} pageCount={pageCount} total={total} />
      </TableCard>
    </>
  );
}


