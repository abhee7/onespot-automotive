import type { Metadata } from "next";
import Link from "next/link";
import { CloudUpload, Images, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageHeader, TableCard } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { FamilyTabs } from "@/components/admin/fuelx/ui";
import { ImportManifestButton, UploadAllAuthorisedButton } from "@/components/admin/powertronic/images-header-actions";
import { ImagesList, type ImageGroup } from "@/components/admin/powertronic/images-list";
import { PT_PERMISSION_FILTERS, PT_PERMISSION_LABEL } from "@/components/admin/powertronic/images-ui";
import { PowertronicNav } from "@/components/admin/powertronic/ui";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { listPowertronicImages } from "@/services/admin/powertronic-images";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PowerTRONIC images" };

/** The three PowerTRONIC products always get a row in the per-product counts, even with no images yet. */
const KNOWN_PRODUCTS = [{ sku: POWERTRONIC.productSku, name: POWERTRONIC.productName }, ...POWERTRONIC.accessories.map((a) => ({ sku: a.sku, name: a.name }))];

function Kpi({ label, value, href, icon: Icon, tone, active }: { label: string; value: number; href: string; icon: typeof Images; tone?: "warn" | "ok" | "info"; active?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-xl bg-card p-4 shadow-[var(--admin-shadow)] transition-shadow hover:shadow-[0_10px_30px_-12px_rgb(23_80_235_/_0.35)]",
        active && "ring-2 ring-brand/40",
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          tone === "warn" ? "bg-warning/15 text-warning" : tone === "ok" ? "bg-success/15 text-success" : tone === "info" ? "bg-sky-500/15 text-sky-600" : "bg-brand-soft text-brand",
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-text-muted">{label}</span>
        <span className="block text-xl font-bold leading-tight">{value}</span>
      </span>
    </Link>
  );
}

export default async function PowertronicImagesPage({ searchParams }: PageProps<"/admin/powertronic/images">) {
  const user = await requirePermission("catalogue.view");
  const isAdmin = can(user.role, "catalogue.approve");
  // alt text, position and image type: catalogue editors; permission, upload, revoke, delete and import: approvers
  const canEdit = can(user.role, "catalogue.edit");

  const sp = await searchParams;
  const all = await listPowertronicImages(db);

  // Products: the known three first (in catalogue order), then any other product the service returned.
  const products = new Map<string, { sku: string; name: string }>();
  for (const p of KNOWN_PRODUCTS) products.set(p.sku, p);
  for (const r of all) products.set(r.productSku, { sku: r.productSku, name: r.productName }); // DB name wins over the constant

  const productParam = first(sp.product);
  const permissionParam = first(sp.permission);
  const productFilter = productParam && products.has(productParam) ? productParam : undefined;
  const permissionFilter = permissionParam && (PT_PERMISSION_FILTERS as readonly string[]).includes(permissionParam) ? permissionParam : undefined;
  const filtered = !!(productFilter || permissionFilter);

  const counts = {
    total: all.length,
    pending: all.filter((r) => r.permission === "AWAITING_PERMISSION").length,
    authorised: all.filter((r) => r.permission === "AUTHORIZED").length,
    uploaded: all.filter((r) => r.permission === "UPLOADED").length,
  };
  const other = counts.total - counts.pending - counts.authorised - counts.uploaded;

  const byProduct = [...products.values()].map((p) => {
    const rows = all.filter((r) => r.productSku === p.sku);
    return {
      ...p,
      total: rows.length,
      pending: rows.filter((r) => r.permission === "AWAITING_PERMISSION").length,
      authorised: rows.filter((r) => r.permission === "AUTHORIZED").length,
      uploaded: rows.filter((r) => r.permission === "UPLOADED").length,
    };
  });

  const groups: ImageGroup[] = byProduct
    .filter((p) => !productFilter || p.sku === productFilter)
    .map((p) => ({
      key: p.sku,
      sku: p.sku,
      name: p.name,
      total: p.total,
      rows: all
        .filter((r) => r.productSku === p.sku && (!permissionFilter || r.permission === permissionFilter))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
        .map((r) => ({
          id: r.id,
          productName: r.productName,
          url: r.url,
          sourceUrl: r.sourceUrl,
          sourcePageUrl: r.sourcePageUrl,
          alt: r.alt,
          sortOrder: r.sortOrder,
          imageType: r.imageType,
          permission: r.permission,
          permissionNote: r.permissionNote,
          permissionUpdatedAt: r.permissionUpdatedAt,
          publicId: r.publicId,
          width: r.width,
          height: r.height,
          createdAt: r.createdAt,
        })),
    }))
    // With only a permission filter, hide products that have nothing in that state.
    .filter((g) => productFilter || !permissionFilter || g.rows.length > 0);

  const qs = (permission?: string) => {
    const p = new URLSearchParams();
    if (productFilter) p.set("product", productFilter);
    if (permission) p.set("permission", permission);
    const s = p.toString();
    return `/admin/powertronic/images${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="PowerTRONIC images"
        description="Official Race Dynamics images for the PowerTRONIC ECU, Map Switch and Quickshifter. Images stay private until an admin records the manufacturer's permission and uploads them to Cloudinary; only uploaded images are ever shown to customers."
        actions={
          isAdmin ? (
            <>
              <UploadAllAuthorisedButton count={counts.authorised} />
              <ImportManifestButton />
            </>
          ) : undefined
        }
      />
      <div>
        <FamilyTabs page="images" active="powertronic" />
        <PowertronicNav active="images" />
      </div>

      {!isAdmin && (
        <p role="status" className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-text-muted">
          Your role can edit alt text, position and image type. Recording permission, uploading, revoking, deleting and importing are admin-only.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total images" value={counts.total} href={qs()} icon={Images} active={!permissionFilter} />
        <Kpi label={PT_PERMISSION_LABEL.AWAITING_PERMISSION} value={counts.pending} href={qs("AWAITING_PERMISSION")} icon={ShieldAlert} tone={counts.pending ? "warn" : undefined} active={permissionFilter === "AWAITING_PERMISSION"} />
        <Kpi label="Authorised – not uploaded" value={counts.authorised} href={qs("AUTHORIZED")} icon={ShieldCheck} tone="info" active={permissionFilter === "AUTHORIZED"} />
        <Kpi label="Uploaded (public)" value={counts.uploaded} href={qs("UPLOADED")} icon={CloudUpload} tone="ok" active={permissionFilter === "UPLOADED"} />
      </div>
      {other > 0 && <p className="text-xs text-text-muted">{other} image{other === 1 ? " is" : "s are"} in another permission state.</p>}

      <TableCard>
        <div className="border-b border-border px-4 py-3">
          <h3 className="font-heading text-sm font-semibold tracking-tight">Images by product</h3>
        </div>
        <ul className="divide-y divide-border">
          {byProduct.map((p) => (
            <li key={p.sku} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <Link href={`/admin/powertronic/images?product=${encodeURIComponent(p.sku)}`} className={cn("font-medium hover:underline", productFilter === p.sku && "text-brand")}>
                {p.name} <span className="font-mono text-xs font-normal text-text-muted">{p.sku}</span>
              </Link>
              <span className="text-xs text-text-muted">
                <span className="font-semibold text-foreground">{p.total}</span> total · {p.pending} pending · {p.authorised} authorised · {p.uploaded} uploaded
              </span>
            </li>
          ))}
        </ul>
      </TableCard>

      <div>
        <FilterBar
          hideSearch
          filters={[
            { name: "product", label: "Product", options: byProduct.map((p) => ({ value: p.sku, label: p.name })) },
            { name: "permission", label: "Permission", options: PT_PERMISSION_FILTERS.map((s) => ({ value: s, label: PT_PERMISSION_LABEL[s] })) },
          ]}
        />

        {counts.total === 0 ? (
          <TableCard className="space-y-2 px-4 py-12 text-center">
            <p className="font-medium">No PowerTRONIC images yet.</p>
            <p className="text-sm text-text-muted">
              {isAdmin
                ? "Use “Import manifest” to add the official images from data/powertronic-images.json. They arrive as “Image permission pending” and stay private."
                : "An admin can import the official images from the manifest. They arrive as “Image permission pending” and stay private."}
            </p>
          </TableCard>
        ) : groups.length === 0 ? (
          <TableCard className="px-4 py-12 text-center text-sm text-text-muted">
            No images match the filters.{" "}
            <Link href="/admin/powertronic/images" className="text-brand hover:underline">
              Clear filters
            </Link>
          </TableCard>
        ) : (
          <ImagesList groups={groups} isAdmin={isAdmin} canEdit={canEdit} filtered={filtered} />
        )}
      </div>
    </div>
  );
}
