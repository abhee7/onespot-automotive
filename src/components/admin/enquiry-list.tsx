"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { deleteEnquiryAction, updateEnquiryAction } from "@/actions/admin/crm";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { ENQUIRY_STATUSES, enquiryUpdateSchema, type EnquiryUpdateInput } from "@/validations/admin";
import { EmptyRow, EnquiryStatusBadge, EnquiryTypeBadge, Pill, TableCard } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { Field, applyServerErrors } from "./form-bits";
import { runConfirmed } from "./reauth";

export type EnquiryRowData = {
  id: string;
  type: string;
  status: string;
  name: string;
  email: string | null;
  phone: string | null;
  subject: string | null;
  message: string;
  bikeModel: string | null;
  adminNote: string | null;
  isSample: boolean;
  createdAt: string;
  product: { id: string; name: string; slug: string } | null;
  customer: { id: string; name: string } | null;
};

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

function DetailSheet({ enquiry, onClose }: { enquiry: EnquiryRowData | null; onClose: () => void }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EnquiryUpdateInput>({
    resolver: zodResolver(enquiryUpdateSchema),
    values: { status: (enquiry?.status ?? "NEW") as EnquiryUpdateInput["status"], adminNote: enquiry?.adminNote ?? "" },
  });

  const submit = handleSubmit(async (values) => {
    if (!enquiry) return;
    setSaving(true);
    try {
      const res = await runConfirmed(() => updateEnquiryAction(enquiry.id, values));
      if (res.ok) {
        toast.success("Enquiry updated");
        router.refresh();
        onClose();
      } else {
        toast.error(res.error);
        applyServerErrors(setError, res.fieldErrors);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  });

  return (
    <Sheet open={!!enquiry} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {enquiry && (
          <>
            <SheetHeader>
              <SheetTitle>{enquiry.subject || `${label(enquiry.type)} enquiry`}</SheetTitle>
              <SheetDescription>Received {formatDateTime(enquiry.createdAt)}</SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 text-sm">
              <div className="flex flex-wrap gap-1.5">
                <EnquiryTypeBadge type={enquiry.type} />
                <EnquiryStatusBadge status={enquiry.status} />
                {enquiry.isSample && <Pill tone="gray">Sample</Pill>}
              </div>
              <dl className="space-y-2 rounded-sm border border-line bg-surface-2/40 p-3">
                <div>
                  <dt className="text-xs text-text-muted">Customer</dt>
                  <dd>
                    {enquiry.customer ? (
                      <Link href={`/admin/customers/${enquiry.customer.id}`} className="text-brand hover:underline">
                        {enquiry.name}
                      </Link>
                    ) : (
                      enquiry.name
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-muted">Email</dt>
                  <dd>{enquiry.email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-muted">Phone</dt>
                  <dd>{enquiry.phone || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-muted">Bike model</dt>
                  <dd>{enquiry.bikeModel || "—"}</dd>
                </div>
                {enquiry.product && (
                  <div>
                    <dt className="text-xs text-text-muted">Product</dt>
                    <dd>
                      <Link href={`/admin/products/${enquiry.product.id}`} className="text-brand hover:underline">
                        {enquiry.product.name}
                      </Link>
                    </dd>
                  </div>
                )}
              </dl>
              <div>
                <p className="mb-1 text-xs text-text-muted">Message</p>
                <p className="whitespace-pre-wrap rounded-sm border border-line p-3">{enquiry.message}</p>
              </div>
              <form onSubmit={submit} noValidate className="space-y-3" id="enquiry-form">
                <Field label="Status">
                  <Controller
                    control={control}
                    name="status"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger className="w-full" aria-label="Status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ENQUIRY_STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {label(s)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <Field label="Internal note (not visible to the customer)" htmlFor="enq-note" error={errors.adminNote?.message}>
                  <Textarea id="enq-note" rows={4} {...register("adminNote")} />
                </Field>
              </form>
            </div>
            <SheetFooter className="flex-row justify-between">
              <ConfirmDelete
                action={deleteEnquiryAction.bind(null, enquiry.id)}
                title="Delete this enquiry?"
                description="The enquiry and your internal note will be permanently removed. This cannot be undone."
                successMessage="Enquiry deleted"
                iconOnly={false}
                onDone={onClose}
              />
              <Button type="submit" form="enquiry-form" variant="brand" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />} Save
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function EnquiryList({ items }: { items: EnquiryRowData[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((i) => i.id === selectedId) ?? null;
  return (
    <>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead>Subject / message</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Received</TableHead>
              <TableHead className="text-right">View</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={6} message="No enquiries match these filters." />}
            {items.map((e) => (
              <TableRow key={e.id} className="cursor-pointer" onClick={() => setSelectedId(e.id)}>
                <TableCell>
                  <p className="font-medium">{e.name}</p>
                  <p className="text-xs text-text-muted">{e.email || e.phone || "—"}</p>
                </TableCell>
                <TableCell className="max-w-80">
                  <p className="truncate">{e.subject || e.message}</p>
                  {e.product && <p className="truncate text-xs text-text-muted">{e.product.name}</p>}
                </TableCell>
                <TableCell>
                  <EnquiryTypeBadge type={e.type} />
                </TableCell>
                <TableCell>
                  <EnquiryStatusBadge status={e.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-text-muted">{formatDateTime(e.createdAt)}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" aria-label={`Open enquiry from ${e.name}`} onClick={() => setSelectedId(e.id)}>
                    <Eye />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
      <DetailSheet enquiry={selected} onClose={() => setSelectedId(null)} />
    </>
  );
}
