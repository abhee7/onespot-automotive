import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/common";
import { CsvImportForm } from "@/components/admin/powertronic/csv-import-form";
import { ListingTools } from "@/components/admin/powertronic/listing-tools";
import { Panel, PowertronicNav } from "@/components/admin/powertronic/ui";
import { requirePermission } from "@/lib/auth/guards";
import { FITMENT_CSV_COLUMNS, FITMENT_CSV_READ_ONLY_COLUMNS } from "@/lib/powertronic/csv";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PowerTRONIC import & sync" };

export default async function PowertronicImportPage() {
  // A CSV can change Onespot prices and price approval, and the listing tools create products — ADMIN only.
  await requirePermission("catalogue.import");
  return (
    <>
      <PageHeader
        title="PowerTRONIC import & sync"
        description="Listing tools for the 2026 price list, and spreadsheet bulk-editing. Every change is recorded in each record's history and in the import log."
      />
      <PowertronicNav active="import" />
      <div className="space-y-8">
        <section className="space-y-3">
          <div>
            <h2 className="font-heading text-base font-semibold">Listing tools</h2>
            <p className="text-sm text-text-muted">
              Recommended order: Apply PDF provenance → Apply official matching → Sync product listings. Each tool previews first; nothing is written until you confirm.
            </p>
          </div>
          <ListingTools />
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-base font-semibold">CSV import</h2>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <CsvImportForm />
            <Panel title="How it works">
              <div className="space-y-3 px-4 py-3 text-sm text-text-muted">
                <p>
                  Start from{" "}
                  <a href="/api/admin/powertronic/export" className="text-brand hover:underline" download>
                    Export CSV
                  </a>{" "}
                  so you have the right columns and record ids.
                </p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Rows with an <code>id</code> update that record and mark it admin-edited (source imports will no longer overwrite it).</li>
                  <li>Rows without an <code>id</code> create new records. The manufacturer must already exist.</li>
                  <li>A row matching another record&apos;s manufacturer + model + variant + year label fails — records are never merged.</li>
                  <li>
                    <code>onespot_price_inr</code> / <code>price_approved</code> are written to the record&apos;s listing product (logged in its price history).
                  </li>
                  <li>
                    <code>generation_source_urls</code> holds several URLs separated by <code>|</code>.
                  </li>
                  <li>Booleans are <code>yes</code>/<code>no</code>; prices are whole rupees; dates are ISO.</li>
                  <li>Use &ldquo;Check without importing&rdquo; first to see what would change.</li>
                </ul>
                <p className="text-xs">
                  Columns: <span className="font-mono">{FITMENT_CSV_COLUMNS.join(", ")}</span>
                </p>
                <p className="text-xs">
                  Export-only (ignored on import): <span className="font-mono">{FITMENT_CSV_READ_ONLY_COLUMNS.join(", ")}</span>
                </p>
                <p>
                  <Link href="/admin/powertronic/history" className="text-brand hover:underline">
                    Import history
                  </Link>
                </p>
              </div>
            </Panel>
          </div>
        </section>
      </div>
    </>
  );
}
