import Link from "next/link";
import { Check, MessageSquareText } from "lucide-react";
import { FitmentCheck } from "@/components/bike/fitment-check";
import { fitmentHref, yearsLabel } from "@/components/bike/fit";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { DemoBadge } from "@/components/shared/demo-badge";
import { RatingStars } from "@/components/shared/rating-stars";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import type { BikeBrandDTO, FitmentDTO, ProductDetailDTO } from "@/types";


const triggerClass =
  "h-auto flex-none rounded-none border-0 bg-transparent px-0 py-4 font-heading text-xs font-semibold uppercase tracking-[0.16em] after:!bottom-[-1px] after:!bg-brand data-active:!bg-transparent data-active:text-white";

export function ProductSections({
  product,
  brands,
  whatsappNumber,
}: {
  product: ProductDetailDTO;
  brands: BikeBrandDTO[];
  whatsappNumber: string | null;
}) {
  const byBrand = new Map<string, FitmentDTO[]>();
  for (const f of product.fitment) byBrand.set(f.brandName, [...(byBrand.get(f.brandName) ?? []), f]);
  const paragraphs = product.description.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const hasSpecs = product.specs.length > 0;
  const hasFeatures = product.features.length > 0;

  return (
    <Tabs defaultValue="description" className="gap-0">
      <TabsList variant="line" className="h-auto w-full justify-start gap-8 overflow-x-auto rounded-none border-b border-line p-0 scrollbar-none">
        <TabsTrigger value="description" className={triggerClass}>
          Description
        </TabsTrigger>
        {hasSpecs && (
          <TabsTrigger value="specs" className={triggerClass}>
            Specifications
          </TabsTrigger>
        )}
        {hasFeatures && (
          <TabsTrigger value="features" className={triggerClass}>
            Features
          </TabsTrigger>
        )}
        <TabsTrigger value="compatibility" className={triggerClass}>
          Compatible with
        </TabsTrigger>
        <TabsTrigger value="reviews" className={triggerClass}>
          Reviews ({product.reviews.length})
        </TabsTrigger>
      </TabsList>

      <TabsContent value="description" className="pt-10">
        <div className="max-w-3xl space-y-5 text-base leading-relaxed text-text-muted">
          {paragraphs.length ? paragraphs.map((p, i) => <p key={i}>{p}</p>) : <p>{product.shortDescription}</p>}
        </div>
      </TabsContent>

      {hasSpecs && (
        <TabsContent value="specs" className="pt-10">
          <div className="max-w-3xl overflow-x-auto rounded-md border border-line">
            <Table>
              <TableBody>
                {product.specs.map((s, i) => (
                  <TableRow key={`${s.label}-${i}`} className="border-line hover:bg-surface/60">
                    <TableHead
                      scope="row"
                      className="w-2/5 whitespace-normal py-3.5 align-top font-heading text-xs font-semibold uppercase tracking-[0.14em] text-text-muted"
                    >
                      {s.label}
                    </TableHead>
                    <TableCell className="whitespace-normal py-3.5 text-sm">{s.value}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      )}

      {hasFeatures && (
        <TabsContent value="features" className="pt-10">
          <ul className="grid max-w-4xl gap-x-10 gap-y-4 sm:grid-cols-2">
            {product.features.map((f) => (
              <li key={f} className="flex items-start gap-3 text-sm leading-relaxed">
                <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
        </TabsContent>
      )}

      <TabsContent value="compatibility" className="space-y-8 pt-10">
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h3 className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">Compatible with</h3>
          </div>
          {product.fitment.length === 0 ? (
            <div className="rounded-md border border-dashed border-line p-6">
              <p className="text-sm text-text-muted">
                Universal / not bike-specific — no motorcycle fitment recorded. Ask Onespot to confirm it suits your bike.
              </p>
              <WhatsAppButton
                whatsappNumber={whatsappNumber}
                productId={product.id}
                message={`Hi Onespot, will ${product.name} suit my bike? Please confirm fitment.`}
                label="Confirm fitment on WhatsApp"
                variant="outline"
                size="lg"
                className="mt-4 rounded-md border-line"
              />
            </div>
          ) : (
            <div className="space-y-6">
              {[...byBrand.entries()].map(([brand, rows]) => (
                <div key={brand}>
                  <h4 className="mb-2 font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">{brand}</h4>
                  <div className="overflow-x-auto rounded-md border border-line">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-line hover:bg-transparent">
                          <TableHead>Model</TableHead>
                          <TableHead>Years</TableHead>
                          <TableHead>Notes</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((f) => (
                          <TableRow key={f.motorcycleSlug} className="border-line hover:bg-surface/60">
                            <TableCell className="font-medium">
                              <Link href={fitmentHref(f)} className="underline-offset-4 hover:text-brand hover:underline">
                                {f.model}
                              </Link>
                            </TableCell>
                            <TableCell className="tabular-nums">{yearsLabel(f.yearFrom, f.yearTo)}</TableCell>
                            <TableCell className="whitespace-normal text-text-muted">{f.notes ?? "—"}</TableCell>
                            <TableCell>
                              {f.verified === true ? (
                                <span className="font-heading text-[10px] font-semibold uppercase tracking-[0.14em] text-success">Verified</span>
                              ) : (
                                <span className="font-heading text-[10px] font-semibold uppercase leading-snug tracking-[0.1em] text-warning">
                                  Unverified fitment — confirm with Onespot
                                </span>
                              )}
                              <span className="mt-1 block text-[10px] uppercase tracking-[0.14em] text-text-muted">
                                {f.source === "IMPORTED" ? "Imported" : "Manual"}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <FitmentCheck
          fitment={product.fitment}
          brands={brands}
          productId={product.id}
          productName={product.name}
          whatsappNumber={whatsappNumber}
        />
      </TabsContent>
      <TabsContent value="reviews" className="pt-10">
        {product.reviews.length === 0 ? (
          <div className="flex max-w-xl flex-col items-start gap-3 rounded-md border border-dashed border-line p-8">
            <MessageSquareText className="size-7 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
            <p className="font-heading text-lg font-semibold uppercase">No reviews yet</p>
            <p className="text-sm text-text-muted">Reviews will appear here once customers share their experience.</p>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {product.reviews.map((r) => (
              <li key={r.id}>
                <article className="h-full rounded-md border border-line bg-surface p-6">
                  <div className="flex items-center justify-between gap-3">
                    <RatingStars value={r.rating} />
                    {r.isSample && <DemoBadge label="Sample review" />}
                  </div>
                  {r.title && <h3 className="mt-4 font-heading text-lg font-semibold leading-snug">{r.title}</h3>}
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">{r.body}</p>
                  <p className="mt-5 border-t border-line pt-4 text-xs text-text-muted">
                    <span className="font-heading font-semibold text-white">{r.authorName}</span>
                    {r.authorCity && ` · ${r.authorCity}`} · {formatDate(r.createdAt)}
                  </p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}
