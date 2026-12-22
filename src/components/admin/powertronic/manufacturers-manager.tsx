"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createManufacturerAction, deleteManufacturerAction, renameManufacturerAction } from "@/actions/admin/powertronic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STICKY_ACTIONS } from "../catalogue-ui";
import { ActiveBadge, EmptyRow, TableCard } from "../common";
import { ConfirmDelete } from "../confirm-delete";
import { Field } from "../form-bits";
import { FormDialog } from "../form-dialog";
import { runConfirmed } from "../reauth";

export type ManufacturerRow = { id: string; name: string; slug: string; isActive: boolean; motorcycles: number; fitmentsAll: number; records: number; verified: number };

export function ManufacturersManager({ items, canDelete = true }: { items: ManufacturerRow[]; canDelete?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ManufacturerRow | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function openFor(item: ManufacturerRow | null) {
    setEditing(item);
    setName(item?.name ?? "");
    setError(null);
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const r = editing ? await runConfirmed(() => renameManufacturerAction(editing.id, name)) : await runConfirmed(() => createManufacturerAction(name));
      if (!r.ok) {
        setError(r.fieldErrors?.name?.[0] ?? r.error);
        return;
      }
      toast.success(editing ? "Manufacturer renamed" : `Manufacturer “${r.data.name}” added`);
      setOpen(false);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button variant="brand" size="sm" onClick={() => openFor(null)}>
          <Plus /> Add manufacturer
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Manufacturer</TableHead>
              <TableHead className="text-right">PowerTRONIC records</TableHead>
              <TableHead className="text-right">Verified</TableHead>
              <TableHead className="text-right">Shop by Bike models</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className={STICKY_ACTIONS}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={6} message="No manufacturers have PowerTRONIC records yet." />}
            {items.map((m) => {
              const locked = m.motorcycles > 0 || m.fitmentsAll > 0;
              return (
                <TableRow key={m.id}>
                  <TableCell>
                    <p className="font-medium">{m.name}</p>
                    <p className="font-mono text-xs text-text-muted">{m.slug}</p>
                  </TableCell>
                  <TableCell className="text-right">
                    {m.records > 0 ? (
                      <Link href={`/admin/powertronic?mfr=${m.id}`} className="text-brand hover:underline">
                        {m.records}
                      </Link>
                    ) : (
                      0
                    )}
                  </TableCell>
                  <TableCell className="text-right">{m.verified}</TableCell>
                  <TableCell className="text-right">{m.motorcycles}</TableCell>
                  <TableCell>
                    <ActiveBadge active={m.isActive} />
                  </TableCell>
                  <TableCell className={STICKY_ACTIONS}>
                    <div className="flex justify-end gap-1">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/admin/powertronic/new?mfr=${m.id}`}>
                          <Plus /> Record
                        </Link>
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Rename ${m.name}`} onClick={() => openFor(m)}>
                        <Pencil />
                      </Button>
                      {locked ? (
                        <Button variant="ghost" size="icon-sm" disabled aria-label={`${m.name} cannot be deleted`} title="Has motorcycles or fitment records — cannot be deleted">
                          <Trash2 />
                        </Button>
                      ) : (
                        canDelete && (
                          <ConfirmDelete
                            action={deleteManufacturerAction.bind(null, m.id)}
                            title={`Delete manufacturer “${m.name}”?`}
                            description="It has no motorcycles and no fitment records. This cannot be undone."
                            successMessage="Manufacturer deleted"
                          />
                        )
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={editing ? `Rename ${editing.name}` : "Add manufacturer"}
        description={editing ? "Only the display name changes. The URL slug stays the same so existing links and records keep working." : "Creates a motorcycle manufacturer (also used by Shop by Bike). The URL slug is generated once from the name."}
        onSubmit={submit}
        submitting={saving}
        submitLabel={editing ? "Rename" : "Add manufacturer"}
      >
        <Field label="Manufacturer name" htmlFor="mfr-name" required error={error ?? undefined}>
          <Input id="mfr-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} autoFocus />
        </Field>
      </FormDialog>
    </>
  );
}
