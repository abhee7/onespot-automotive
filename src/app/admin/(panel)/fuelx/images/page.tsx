import type { Metadata } from "next";
import Link from "next/link";
import { STICKY_ACTIONS } from "@/components/admin/catalogue-ui";
import { PageHeader, Pill, TableCard } from "@/components/admin/common";
import { FuelxPermissionButton, UploadLineButton } from "@/components/admin/fuelx/record-actions";
import { FamilyTabs } from "@/components/admin/fuelx/ui";
import { Panel } from "@/components/admin/powertronic/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { LINES } from "@/lib/ecu/families";
import { formatDateTime } from "@/lib/format";
import { getFuelxImageState } from "@/services/admin/fuelx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FuelX images" };

export default async function FuelxImagesPage() {
  const user = await requirePermission("catalogue.view");
  const isAdmin = can(user.role, "catalogue.approve");
  const { source, lines } = await getFuelxImageState(db);
  const authorized = !!source?.imagesAuthorized;

  return (
    <div className="space-y-5">
      <PageHeader title="Official images" description="Official Race Dynamics photos stay private until an admin records the manufacturer's permission and uploads them. Customers only ever see uploaded photos." />
      <FamilyTabs page="images" active="fuelx" />

      <Panel
        title="Permission for FuelX photos"
        description="One permission covers the FuelX Lite, Pro and Pro+ photos. PowerTRONIC photos are approved separately."
        action={authorized ? <Pill tone="green">Recorded</Pill> : <Pill tone="amber">Pending</Pill>}
      >
        <div className="space-y-3 px-4 py-4 text-sm">
          {!source ? (
            <p className="text-text-muted">
              The Race Dynamics catalogue has not been imported yet.{" "}
              <Link href="/admin/catalogue?source=race-dynamics" className="text-brand hover:underline">
                Open Catalogue import
              </Link>
            </p>
          ) : (
            <>
              <p>{authorized ? "Race Dynamics has allowed Onespot to use its FuelX photos." : "No permission is recorded, so no FuelX photo can be uploaded."}</p>
              {source.authorizationNote && <p className="whitespace-pre-line break-words text-text-muted">{source.authorizationNote}</p>}
              {source.authorizedAt && (
                <p className="text-xs text-text-muted">
                  Last changed {formatDateTime(source.authorizedAt)}
                  {source.authorizedBy ? ` by ${source.authorizedBy.name}` : ""}
                </p>
              )}
              {isAdmin ? <FuelxPermissionButton authorized={authorized} /> : <p className="text-xs text-text-muted">Only an admin can record or withdraw the permission, or upload photos.</p>}
            </>
          )}
        </div>
      </Panel>

      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Listings</TableHead>
              <TableHead className="text-right">With an uploaded photo</TableHead>
              <TableHead className="text-right">Permission pending</TableHead>
              <TableHead className="text-right">Authorised, not uploaded</TableHead>
              <TableHead className="text-right">Uploaded</TableHead>
              <TableHead className="text-right">Held back</TableHead>
              <TableHead className="text-right">Different photos</TableHead>
              {isAdmin && <TableHead className={STICKY_ACTIONS}>Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => (
              <TableRow key={l.line}>
                <TableCell className="whitespace-nowrap font-medium">
                  <Link href={`/admin/fuelx?line=${LINES[l.line].key}`} className="hover:text-brand">
                    {LINES[l.line].name}
                  </Link>
                </TableCell>
                <TableCell className="text-right">{l.listings}</TableCell>
                <TableCell className="text-right">{l.withPhoto}</TableCell>
                <TableCell className="text-right">{l.pending}</TableCell>
                <TableCell className="text-right">{l.authorized}</TableCell>
                <TableCell className="text-right">{l.uploaded}</TableCell>
                <TableCell className="text-right">{l.held}</TableCell>
                <TableCell className="text-right">{l.distinct}</TableCell>
                {isAdmin && (
                  <TableCell className={STICKY_ACTIONS}>
                    <UploadLineButton line={l.line} count={l.authorized} disabledReason={authorized ? undefined : "Record the permission first"} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
      <p className="text-xs text-text-muted">Race Dynamics uses the same product photo for many motorcycles. The same photo is stored once and shared by its listings. Held back: dyno charts that name a different motorcycle from the listing. They are never uploaded or shown.</p>
    </div>
  );
}
