import Link from "next/link";
import { BadgeCheck, CircleDashed } from "lucide-react";
import { MediaFrame } from "@/components/shared/media-frame";
import { StockBadge } from "@/components/shared/stock-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { discountPercent, formatINR } from "@/lib/format";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { cn } from "@/lib/utils";
import { RemoveFromCompare } from "./compare-controls";
import { specLabels, type CompareFit, type CompareProduct } from "./compare-data";

const NOT_LISTED = "Not listed";
/** Motorcycles listed per product before "and n more". */
const FIT_PREVIEW = 5;

/**
 * On phones the row label sits above its values and spans the table, which leaves the full width to the products.
 * It stays a real <th>, so screen readers still announce it with every value.
 */
function Row({ label, columns, cell }: { label: string; columns: CompareProduct[]; cell: (c: CompareProduct) => React.ReactNode }) {
  return (
    <tr className="relative border-t border-line">
      <th
        scope="row"
        className="text-left align-top text-sm font-normal text-text-muted max-md:absolute max-md:inset-x-0 max-md:top-0 max-md:pt-4 md:py-5 md:pr-6"
      >
        <span className="max-md:sticky max-md:left-0 max-md:px-2">{label}</span>
      </th>
      {columns.map((c) => {
        const value = cell(c);
        return (
          <td
            key={c.product.id}
            className="break-words px-2 pb-5 align-top text-[0.9375rem] leading-relaxed max-md:pt-11 md:px-4 md:pt-5"
          >
            {value ?? <span className="text-text-muted">{NOT_LISTED}</span>}
          </td>
        );
      })}
    </tr>
  );
}

function GroupTitle({ children, span }: { children: React.ReactNode; span: number }) {
  return (
    <tr className="border-t border-line-strong">
      <th scope="colgroup" colSpan={span} className="type-h3 pb-4 pt-10 text-left">
        <span className="max-md:sticky max-md:left-0 max-md:px-2">{children}</span>
      </th>
    </tr>
  );
}

function FitList({ fits }: { fits: CompareFit[] }) {
  return (
    <ul className="space-y-3">
      {fits.map((f) => {
        const Icon = f.verified ? BadgeCheck : CircleDashed;
        return (
          <li key={f.label}>
            {f.label}
            <span className={cn("mt-0.5 flex items-start gap-1.5 text-[0.8125rem] leading-5", f.verified ? "text-success" : "text-warning")}>
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {f.status}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Side-by-side table for 1 to 3 products. Three products scroll sideways on phones, inside the table only. */
export function CompareTable({ columns }: { columns: CompareProduct[] }) {
  const slugs = columns.map((c) => c.product.slug);
  const labels = specLabels(columns);
  const span = columns.length + 1;

  return (
    <div
      role="region"
      aria-label="Product comparison"
      tabIndex={0}
      className="relative -mx-5 overflow-x-auto px-3 sm:-mx-2 sm:px-0 md:mx-0"
    >
      <table className={cn("w-full table-fixed border-collapse", columns.length === 3 && "min-w-[36rem]", columns.length === 1 && "md:max-w-2xl")}>
        <caption className="sr-only">Price, availability, compatibility and specifications of the selected products</caption>
        <colgroup>
          <col className="w-0 md:w-44 lg:w-52" />
          {columns.map((c) => (
            <col key={c.product.id} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td className="p-0" />
            {columns.map((c) => (
              <th key={c.product.id} scope="col" className="px-2 pb-6 text-left align-top font-normal md:px-4">
                <div className="relative">
                  <MediaFrame
                    src={c.image?.url}
                    alt={c.image?.alt || c.product.name}
                    ratio="square"
                    fit="plinth"
                    sizes="(min-width: 1024px) 360px, 45vw"
                    maxWidth={800}
                  />
                  <RemoveFromCompare slug={c.product.slug} name={c.product.name} rest={slugs.filter((s) => s !== c.product.slug)} />
                </div>
                <Link
                  href={`/products/${c.product.slug}`}
                  className="type-h4 mt-4 block break-words underline-offset-4 transition-colors hover:text-brand hover:underline"
                >
                  {c.product.name}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <Row
            label="Price"
            columns={columns}
            cell={(c) => (
              <span className="font-heading text-lg font-semibold tabular-nums sm:text-xl">
                {c.fromPrice && <span className="mr-1 font-sans text-sm font-normal text-text-muted">From</span>}
                {formatINR(c.fromPrice ? c.product.priceFrom : c.product.price)}
              </span>
            )}
          />
          <Row
            label="MRP"
            columns={columns}
            cell={(c) => {
              if (!c.mrp) return null;
              const pct = c.mrp.label ? null : discountPercent(c.product.price, c.mrp.amount);
              return (
                <>
                  <span className="tabular-nums">{formatINR(c.mrp.amount)}</span>
                  {pct ? <span className="ml-2 font-medium text-brand">{pct}% off</span> : null}
                  {c.mrp.label && <span className="mt-0.5 block text-[0.8125rem] leading-5 text-text-muted">{c.mrp.label}</span>}
                </>
              );
            }}
          />
          <Row
            label="Availability"
            columns={columns}
            cell={(c) =>
              c.product.toOrder ? <Badge variant="neutral">{SUPPLIED_TO_ORDER}</Badge> : <StockBadge stock={c.product.stock} lowStockThreshold={c.product.lowStockThreshold} />
            }
          />
          <Row label="Brand" columns={columns} cell={(c) => c.product.brand?.name ?? null} />
          <Row
            label="Category"
            columns={columns}
            cell={(c) => (c.product.category.parent ? `${c.product.category.parent.name} / ${c.product.category.name}` : c.product.category.name)}
          />
          {columns.some((c) => c.product.options.length > 0) && (
            <Row
              label="Options"
              columns={columns}
              cell={(c) =>
                c.product.options.length > 0
                  ? c.product.options.map((o) => (
                      <span key={o.name} className="block">
                        {o.name}: {o.values.join(", ")}
                      </span>
                    ))
                  : null
              }
            />
          )}

          <GroupTitle span={span}>Compatibility</GroupTitle>
          <Row
            label="Listed for"
            columns={columns}
            cell={(c) =>
              c.fitNote ? (
                <span className="text-sm text-text-muted">{c.fitNote}</span>
              ) : (
                <>
                  <FitList fits={c.fits.slice(0, FIT_PREVIEW)} />
                  {c.fits.length > FIT_PREVIEW && (
                    <Link
                      href={`/products/${c.product.slug}#compatibility`}
                      className="mt-3 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 hover:text-brand"
                    >
                      See {c.fits.length - FIT_PREVIEW} more
                      <span className="sr-only"> motorcycles for {c.product.name}</span>
                    </Link>
                  )}
                </>
              )
            }
          />
          {columns.some((c) => c.generation) && <Row label="ECU generation" columns={columns} cell={(c) => c.generation} />}

          <GroupTitle span={span}>Specifications</GroupTitle>
          {labels.length === 0 ? (
            <tr className="border-t border-line">
              <td colSpan={span} className="py-5 text-[0.9375rem] text-text-muted">
                No specifications are listed for {columns.length === 1 ? "this product" : "these products"}. Ask us if you need a measurement or material.
              </td>
            </tr>
          ) : (
            labels.map((label) => (
              <Row
                key={label}
                label={label}
                columns={columns}
                cell={(c) => {
                  const values = c.specs.filter((s) => s.label === label).map((s) => s.value);
                  return values.length ? values.join(", ") : null;
                }}
              />
            ))
          )}

          <tr className="border-t border-line">
            <td className="p-0" />
            {columns.map((c) => (
              <td key={c.product.id} className="px-2 pt-6 align-top md:px-4">
                <Button asChild variant="surface" size="lg" className="w-full px-2">
                  <Link href={`/products/${c.product.slug}`}>
                    View product<span className="sr-only">: {c.product.name}</span>
                  </Link>
                </Button>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
