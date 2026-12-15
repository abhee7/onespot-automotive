// Grouped image list for Admin → PowerTRONIC → Images. Server component; row actions are client islands.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDateTime } from "@/lib/format";
import { TableCard } from "../common";
import { ImageRowActions } from "./images-actions";
import { ExtLink, hostOf, imageTypeLabel, PtImageThumb, PtPermissionPill } from "./images-ui";

export type ImageListRow = {
  id: string;
  productName: string;
  url: string;
  sourceUrl: string | null;
  sourcePageUrl: string | null;
  alt: string;
  sortOrder: number;
  imageType: string | null;
  permission: string;
  permissionNote: string | null;
  permissionUpdatedAt: Date | null;
  publicId: string | null;
  width: number | null;
  height: number | null;
  createdAt: Date;
};

export type ImageGroup = { key: string; sku: string; name: string; total: number; rows: ImageListRow[] };

const dims = (r: ImageListRow) => (r.width && r.height ? `${r.width} × ${r.height}px` : "Size unknown");

function Details({ r }: { r: ImageListRow }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-text-muted">
        <span className="font-mono font-semibold text-foreground">#{r.sortOrder}</span>
        <span>{imageTypeLabel(r.imageType)}</span>
      </p>
      <p className="whitespace-normal break-words text-sm">{r.alt || <span className="text-text-muted">No alt text</span>}</p>
      <p className="text-xs text-text-muted">
        {dims(r)} · Imported {formatDate(r.createdAt)}
      </p>
    </div>
  );
}

function Permission({ r }: { r: ImageListRow }) {
  return (
    <div className="min-w-0 space-y-1">
      <PtPermissionPill permission={r.permission} />
      {r.permissionNote ? <p className="whitespace-normal break-words text-xs">{r.permissionNote}</p> : <p className="text-xs text-text-muted">No permission note</p>}
      {r.permissionUpdatedAt && <p className="text-[11px] text-text-muted">Updated {formatDateTime(r.permissionUpdatedAt)}</p>}
    </div>
  );
}

function Sources({ r }: { r: ImageListRow }) {
  const host = hostOf(r.sourcePageUrl);
  return (
    <div className="flex flex-col items-start gap-1">
      {r.sourceUrl ? <ExtLink href={r.sourceUrl}>View original</ExtLink> : <span className="text-xs text-text-muted">No original URL</span>}
      {r.sourcePageUrl ? <ExtLink href={r.sourcePageUrl}>Source page{host ? ` (${host})` : ""}</ExtLink> : <span className="text-xs text-text-muted">No source page</span>}
      {r.permission === "UPLOADED" && r.publicId && <span className="break-all font-mono text-[11px] text-text-muted">{r.publicId}</span>}
    </div>
  );
}

export function ImagesList({ groups, isAdmin, canEdit, filtered }: { groups: ImageGroup[]; isAdmin: boolean; canEdit: boolean; filtered: boolean }) {
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`grp-${g.key}`}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h3 id={`grp-${g.key}`} className="font-heading text-sm font-semibold tracking-tight">
              {g.name} <span className="font-mono text-xs font-normal text-text-muted">{g.sku}</span>
            </h3>
            <p className="text-xs text-text-muted">
              {filtered && g.rows.length !== g.total ? `${g.rows.length} of ${g.total}` : g.total} image{g.total === 1 ? "" : "s"}
            </p>
          </div>

          {g.rows.length === 0 ? (
            <TableCard className="px-4 py-8 text-center text-sm text-text-muted">{filtered ? "No images match the filters for this product." : "No images imported for this product yet."}</TableCard>
          ) : (
            <>
              {/* md+ : table */}
              <TableCard className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">Preview</TableHead>
                      <TableHead>Image</TableHead>
                      <TableHead className="w-64">Permission</TableHead>
                      <TableHead className="w-44">Source</TableHead>
                      <TableHead className="w-56">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {g.rows.map((r) => (
                      <TableRow key={r.id} className="align-top">
                        <TableCell className="align-top">
                          <PtImageThumb permission={r.permission} url={r.url} alt={r.alt} />
                        </TableCell>
                        <TableCell className="whitespace-normal align-top">
                          <Details r={r} />
                        </TableCell>
                        <TableCell className="whitespace-normal align-top">
                          <Permission r={r} />
                        </TableCell>
                        <TableCell className="align-top">
                          <Sources r={r} />
                        </TableCell>
                        <TableCell className="whitespace-normal align-top">
                          <ImageRowActions image={actionRow(r)} isAdmin={isAdmin} canEdit={canEdit} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableCard>

              {/* small screens : cards */}
              <ul className="space-y-3 md:hidden">
                {g.rows.map((r) => (
                  <li key={r.id} className="space-y-3 rounded-xl bg-card p-4 shadow-[var(--admin-shadow)]">
                    <div className="flex gap-3">
                      <PtImageThumb permission={r.permission} url={r.url} alt={r.alt} />
                      <Details r={r} />
                    </div>
                    <Permission r={r} />
                    <Sources r={r} />
                    <ImageRowActions image={actionRow(r)} isAdmin={isAdmin} canEdit={canEdit} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      ))}
    </div>
  );
}

function actionRow(r: ImageListRow) {
  return { id: r.id, productName: r.productName, alt: r.alt, sortOrder: r.sortOrder, imageType: r.imageType, permission: r.permission };
}
