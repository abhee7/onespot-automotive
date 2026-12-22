import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { deleteModificationAction } from "@/actions/admin/content";
import { ActiveBadge, EmptyRow, PageHeader, Pill, TableCard, Thumb } from "@/components/admin/common";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { listModifications } from "@/services/admin/content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Modifications" };

export default async function ModificationsPage() {
  await requirePermission("content.edit");
  const items = await listModifications();
  return (
    <>
      <PageHeader
        title="Modifications"
        description="Showcase builds shown on the storefront."
        actions={
          <Button asChild variant="brand" size="sm">
            <Link href="/admin/modifications/new">
              <Plus /> New modification
            </Link>
          </Button>
        }
      />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
              <TableHead>Build</TableHead>
              <TableHead>Bike</TableHead>
              <TableHead className="text-right">Gallery</TableHead>
              <TableHead className="text-right">Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={7} message="No modifications yet." />}
            {items.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <Thumb src={m.coverImage} />
                </TableCell>
                <TableCell>
                  <Link href={`/admin/modifications/${m.id}`} className="font-medium hover:text-brand">
                    {m.title}
                  </Link>
                  <p className="text-xs text-text-muted">{m.buildType}</p>
                </TableCell>
                <TableCell className="text-text-muted">{m.bike}</TableCell>
                <TableCell className="text-right">{m.images}</TableCell>
                <TableCell className="text-right">{m.sortOrder}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <ActiveBadge active={m.isPublished} on="Published" off="Draft" />
                    {m.isFeatured && <Pill tone="orange">Featured</Pill>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${m.title}`}>
                      <Link href={`/admin/modifications/${m.id}`}>
                        <Pencil />
                      </Link>
                    </Button>
                    <ConfirmDelete
                      action={deleteModificationAction.bind(null, m.id)}
                      title={`Delete “${m.title}”?`}
                      description="The build and its gallery will be removed from the storefront. This cannot be undone."
                      successMessage="Modification deleted"
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </>
  );
}
