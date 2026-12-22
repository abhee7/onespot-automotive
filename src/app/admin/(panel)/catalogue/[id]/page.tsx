import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ExternalLink } from "lucide-react";
import { FlagPills, ProductStatusPill, StagedStatusPill, priceRange } from "@/components/admin/catalogue-ui";
import { PageHeader, Pill, TableCard } from "@/components/admin/common";
import { DuplicateButtons, ImportButton } from "@/components/admin/staged-actions";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { getStaged } from "@/services/admin/catalogue/queries";
import { htmlToText, parsePriceInr } from "@/services/admin/catalogue/normalise";
import { getSourceDef } from "@/services/admin/catalogue/sources";
import { SOURCE_KEY, type SourceRecord } from "@/services/admin/catalogue/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staged product" };

function Card({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <TableCard className={className}>
      <div className="border-b border-border px-4 py-3">
        <h3 className="font-heading text-sm font-semibold">{title}</h3>
      </div>
      <div className="space-y-3 p-4 text-sm">{children}</div>
    </TableCard>
  );
}

function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2">
      <dt className="text-text-muted">{k}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

const show = (v: unknown): string => (v == null ? "—" : typeof v === "string" ? v || "—" : JSON.stringify(v));

export default async function StagedDetailPage({ params }: PageProps<"/admin/catalogue/[id]">) {
  const user = await requirePermission("catalogue.view");
  const canImport = can(user.role, "catalogue.edit");
  const { id } = await params;
  const data = await getStaged(db, id);
  if (!data) notFound();
  const { staged, source, preview, matchedMotorcycles, duplicate, product } = data;
  const rec = staged.data as unknown as SourceRecord;
  const [category, brand] = await Promise.all([
    db.category.findUnique({ where: { slug: preview.categorySlug }, select: { name: true } }),
    preview.brandSlug ? db.brand.findUnique({ where: { slug: preview.brandSlug }, select: { name: true } }) : null,
  ]);
  const conflict = staged.conflict && typeof staged.conflict === "object" ? (staged.conflict as Record<string, { before: unknown; after: unknown }>) : null;
  const description = rec.sourceDescriptionText?.trim() || htmlToText(rec.sourceDescriptionHtml);
  const images = [...(rec.images ?? [])].sort((a, b) => a.position - b.position);
  const importable = staged.status === "READY_TO_IMPORT" || staged.status === "FAILED";
  const isEcu = getSourceDef(source.key).kind === "ECU";
  const srcQuery = source.key === SOURCE_KEY ? "" : `source=${source.key}`;
  // an ECU record can match fitments that have no product of their own, so the flag alone is enough to ask for a decision
  const needsDecision = !product && (!!duplicate || staged.reviewFlags.includes("possible_duplicate"));
  const matchNote = data.logs.find((l) => l.action === "MATCH" && l.level === "WARN")?.message;
  const confidenceFor = (make: string, model: string) =>
    (rec.compatibility ?? []).find((c) => c.make.toLowerCase() === make.toLowerCase() && c.model.toLowerCase() === model.toLowerCase())?.confidence ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={staged.title}
        description={`Staged ${staged.status === "IMPORTED" || staged.status === "PUBLISHED" ? "and imported " : ""}from ${source.name} · extracted ${formatDateTime(staged.extractedAt)}`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/catalogue${srcQuery ? `?${srcQuery}` : ""}`}>
                <ArrowLeft /> Back
              </Link>
            </Button>
            {product ? (
              <Button asChild variant="brand" size="sm">
                <Link href={`/admin/products/${product.id}`}>Open Onespot product</Link>
              </Button>
            ) : (
              canImport && <ImportButton stagedId={staged.id} disabled={!importable} reason={`Only Ready to import or Failed rows can be imported (this one is ${staged.status}).`} />
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StagedStatusPill status={staged.status} />
        <FlagPills flags={staged.reviewFlags} />
        {staged.error && <Pill tone="red">{staged.error}</Pill>}
      </div>

      {needsDecision && (
        <TableCard className="border border-warning/40">
          <div className="space-y-3 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-warning">
              <AlertTriangle className="size-4" /> Possible duplicate of an existing Onespot {duplicate ? "product" : "record"}
            </p>
            {isEcu && matchNote && <p>{matchNote}</p>}
            {duplicate && <p>
              <Link href={`/admin/products/${duplicate.id}`} className="font-medium text-brand hover:underline">
                {duplicate.name}
              </Link>{" "}
              <span className="text-text-muted">
                · {duplicate.sku} · <ProductStatusPill status={duplicate.status} />
              </span>
            </p>}
            <p className="text-xs text-text-muted">{!duplicate && "Linking is not possible here, because the matching record has no product of its own. "}Link keeps the Onespot product untouched and only fills in source provenance. Import as new creates a separate draft. Skip archives this staged row.</p>
            {canImport ? <DuplicateButtons stagedId={staged.id} canLink={!!duplicate} /> : <p className="text-xs text-text-muted">An admin decides this.</p>}
          </div>
        </TableCard>
      )}

      {conflict && (
        <TableCard className="border border-sky-500/40">
          <div className="space-y-3 p-4 text-sm">
            <p className="font-medium">Source changed since this product was imported</p>
            <p className="text-xs text-text-muted">The latest sync found these differences in the SOURCE data. Onespot fields (name, description, prices, images) were not overwritten — review and apply any wanted changes by hand.</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Field</TableHead>
                  <TableHead>Before</TableHead>
                  <TableHead>After</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Object.entries(conflict).map(([field, c]) => (
                  <TableRow key={field}>
                    <TableCell className="font-medium">{field}</TableCell>
                    <TableCell className="max-w-80 whitespace-normal break-words text-text-muted">{show(c.before).slice(0, 400)}</TableCell>
                    <TableCell className="max-w-80 whitespace-normal break-words">{show(c.after).slice(0, 400)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TableCard>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Card title="Source data (read-only)">
            <dl className="space-y-2">
              <KV k="Title">{rec.title}</KV>
              <KV k="Vendor">{show(rec.vendor)}</KV>
              <KV k="Type">{show(rec.productType)}</KV>
              <KV k="Tags">{rec.tags?.length ? rec.tags.join(", ") : "—"}</KV>
              <KV k="Collections">{rec.collections?.length ? rec.collections.map((c) => c.title).join(", ") : "—"}</KV>
              <KV k="Source URL">
                <a href={staged.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 break-all text-brand hover:underline">
                  {staged.sourceUrl} <ExternalLink className="size-3 shrink-0" />
                </a>
              </KV>
              <KV k="Source price">{priceRange(staged.sourcePriceMin, staged.sourcePriceMax)}</KV>
            </dl>
            {rec.options?.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-text-muted">Options</p>
                <ul className="space-y-1">
                  {rec.options.map((o) => (
                    <li key={o.name} className="text-xs">
                      <b>{o.name}:</b> {o.values.join(", ")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {rec.specs && Object.keys(rec.specs).length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-text-muted">Specs</p>
                <dl className="space-y-0.5 text-xs">
                  {Object.entries(rec.specs).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[130px_1fr] gap-2">
                      <dt className="text-text-muted">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <div>
              <p className="mb-1 text-xs font-medium text-text-muted">Source description (plain text)</p>
              <p className="max-h-64 overflow-y-auto whitespace-pre-line rounded-sm border border-line bg-surface-2/40 p-3 text-xs">{description || "No description in the source."}</p>
            </div>
          </Card>

          <Card title={`Variants (${rec.variants?.length ?? 0})`}>
            <div className="-mx-4 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Source price</TableHead>
                    <TableHead>Source availability (not Onespot stock)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(rec.variants ?? []).map((v) => {
                    const p = parsePriceInr(v.price);
                    return (
                      <TableRow key={String(v.sourceVariantId)}>
                        <TableCell className="max-w-56 whitespace-normal">{v.title}</TableCell>
                        <TableCell className="text-text-muted">{v.sku ?? "—"}</TableCell>
                        <TableCell className="text-right font-heading">{p == null ? "—" : `₹${p.toLocaleString("en-IN")}`}</TableCell>
                        <TableCell>{v.sourceAvailable == null ? "—" : v.sourceAvailable ? "Available at source" : "Unavailable at source"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card title={`Images (${images.length}) — source references`}>
            {images.length === 0 ? (
              <p className="text-text-muted">No images in the source.</p>
            ) : (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {images.map((im) => (
                  <li key={im.url} className="overflow-hidden rounded-sm border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={im.url} alt={im.alt ?? ""} loading="lazy" className="aspect-square w-full object-cover" />
                    <p className="px-1.5 py-1 text-[11px] text-text-muted">
                      #{im.position} · {im.width && im.height ? `${im.width}×${im.height}` : "size n/a"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-text-muted">Shown from the source for admin review only. They are never shown on the storefront until authorised and uploaded to Onespot storage.</p>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Onespot preview (what the draft would contain)">
            <dl className="space-y-2">
              <KV k="Name">{preview.name}</KV>
              <KV k="Category">
                {category?.name ?? preview.categorySlug}
                {preview.categoryGuessed && <Pill tone="amber" className="ml-2">Guessed</Pill>}
              </KV>
              <KV k="Brand">{brand?.name ?? preview.brandSlug ?? "—"}</KV>
              <KV k="Slug">{preview.handle}</KV>
              <KV k="SKU">{preview.sku ?? "Generated on import"}</KV>
              <KV k="Onespot price">
                <span className="text-text-muted">Not set — you choose it after import (source price is never copied automatically)</span>
              </KV>
              <KV k="Variants">{preview.variants.length}</KV>
              <KV k="Flags">
                <FlagPills flags={preview.flags} />
              </KV>
            </dl>
            {product && (
              <p className="rounded-sm border border-line bg-surface-2/40 p-2 text-xs">
                Imported as{" "}
                <Link href={`/admin/products/${product.id}`} className="text-brand hover:underline">
                  {product.name}
                </Link>{" "}
                <ProductStatusPill status={product.status} />
              </p>
            )}
          </Card>

          <Card title={`Fitment (${matchedMotorcycles.length} motorcycles)`}>
            {matchedMotorcycles.length === 0 ? (
              <p className="text-text-muted">No motorcycle fitment was extracted.</p>
            ) : (
              <ul className="divide-y divide-border">
                {matchedMotorcycles.map((m, i) => {
                  const conf = confidenceFor(m.entry.make, m.entry.model);
                  return (
                    <li key={i} className="space-y-1 py-2 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {m.entry.make} {m.entry.model}
                        </span>
                        <span className="text-xs text-text-muted">{m.entry.yearFrom || m.entry.yearTo ? `${m.entry.yearFrom ?? "?"}–${m.entry.yearTo ?? "?"}` : "years unspecified"}</span>
                        {m.matched ? <Pill tone={m.matched.isActive ? "green" : "amber"}>{m.matched.isActive ? "Matched" : "Matched (inactive)"}</Pill> : <Pill tone="orange">Will be created inactive</Pill>}
                        {conf && <Pill tone="gray">Confidence: {conf}</Pill>}
                      </div>
                      {m.entry.evidence && <p className="text-xs text-text-muted">Evidence: “{m.entry.evidence}”</p>}
                    </li>
                  );
                })}
              </ul>
            )}
            {preview.fitment.unclear.length > 0 && (
              <p className="text-xs text-warning">Unclear fitment text (not mapped): {preview.fitment.unclear.join("; ")}</p>
            )}
            <p className="text-xs text-text-muted">
              {isEcu
                ? "A PowerTRONIC or FuelX record gets its own compatibility record with this product page as evidence. The Shop by Bike link stays unverified until an admin checks it."
                : "Imported fitment is always unverified until an admin verifies it on the product."}
            </p>
          </Card>

          <Card title="Activity for this row">
            {data.logs.length === 0 ? (
              <p className="text-text-muted">No activity recorded.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {data.logs.slice(0, 12).map((l) => (
                  <li key={l.id} className="flex items-start gap-2">
                    <Pill tone={l.level === "ERROR" ? "red" : l.level === "WARN" ? "amber" : "gray"}>{l.level}</Pill>
                    <span className="min-w-0 flex-1">{l.message}</span>
                    <span className="shrink-0 text-text-muted">{formatDateTime(l.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href={`/admin/catalogue?view=log${srcQuery ? `&${srcQuery}` : ""}`} className="text-xs text-brand hover:underline">
              Open the full activity log
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
