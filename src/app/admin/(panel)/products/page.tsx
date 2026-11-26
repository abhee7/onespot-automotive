import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { deleteProductAction, toggleProductActiveAction } from "@/actions/admin/products";
import { ActionSwitch } from "@/components/admin/action-switch";
import { ActiveBadge, EmptyRow, PageHeader, Pagination, Pill, StockBadge, TableCard, Thumb } from "@/components/admin/common";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { BikeFilter } from "@/components/admin/bike-filter";
import { FilterBar } from "@/components/admin/filter-bar";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/guards";
import { discountPercent, formatINR } from "@/lib/format";
import { listBikeFilterOptions } from "@/services/admin/motorcycles";
import { getProductOptions, listProducts } from "@/services/admin/products";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  await requireUser();
  const sp = await searchParams;
  const [{ items, page, pageCount, total }, options, bikeBrands] = await Promise.all([listProducts(sp), getProductOptions(), listBikeFilterOptions()]);

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage the catalogue. Changes appear on the storefront immediately."
        actions={
          <>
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
          { name: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
          { name: "stock", label: "Stock", options: [{ value: "in", label: "In stock" }, { value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" }] },
        ]}
      />
      <BikeFilter brands={bikeBrands} />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
              <TableHead>Product</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Fitment</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={8} message="No products match these filters." />}
            {items.map((p) => {
              const disc = discountPercent(p.price, p.compareAtPrice);
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <Thumb src={p.images[0]?.url} alt={p.images[0]?.alt} />
                  </TableCell>
                  <TableCell className="max-w-72">
                    <Link href={`/admin/products/${p.id}`} className="block truncate font-medium hover:text-brand">
                      {p.name}
                    </Link>
                    <span className="text-xs text-text-muted">
                      {p.sku}
                      {p.brand ? ` · ${p.brand.name}` : ""}
                    </span>
                  </TableCell>
                  <TableCell className="text-text-muted">{p.category.name}</TableCell>
                  <TableCell className="text-right text-text-muted">{p._count.compatibility} models</TableCell>
                  <TableCell className="text-right">
                    <span className="font-heading">{formatINR(p.price)}</span>
                    {disc && (
                      <span className="ml-1.5">
                        <Pill tone="green">-{disc}%</Pill>
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-heading">{p.stock}</span>
                      <StockBadge stock={p.stock} threshold={p.lowStockThreshold} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <ActionSwitch checked={p.isActive} label={`Toggle ${p.name} active`} action={toggleProductActiveAction.bind(null, p.id)} onMessage="Product activated" offMessage="Product deactivated" />
                      <ActiveBadge active={p.isActive} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${p.name}`}>
                        <Link href={`/admin/products/${p.id}`}>
                          <Pencil />
                        </Link>
                      </Button>
                      <ConfirmDelete
                        action={deleteProductAction.bind(null, p.id)}
                        title={`Delete “${p.name}”?`}
                        description="This permanently removes the product, its images, compatibility and reviews from the store. Past orders keep their line items. This cannot be undone."
                        successMessage="Product deleted"
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <Pagination basePath="/admin/products" params={sp} page={page} pageCount={pageCount} total={total} />
      </TableCard>
    </>
  );
}

