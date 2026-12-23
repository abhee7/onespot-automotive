import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PlayCircle } from "lucide-react";
import { OrderStatusBadge, PageHeader, Pill, TableCard } from "@/components/admin/common";
import { ComplaintStatusBadge, ComplaintTypeBadge } from "@/components/admin/complaint-badges";
import { ComplaintDecisionForm, ComplaintNoteForm, ComplaintStatusForm, ManualReviewToggle } from "@/components/admin/complaint-forms";
import { Button } from "@/components/ui/button";
import { DAMAGE_REPORT_HOURS } from "@/content/policies";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { DECIDABLE_STATUSES, RESOLUTION_LABELS, hoursAfterDelivery, type ComplaintStatusKey, type ResolutionKey } from "@/lib/complaints/rules";
import { formatDateTime, formatINR } from "@/lib/format";
import { getComplaint, getComplaintHistory } from "@/services/admin/complaints";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Problem report" };

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <TableCard>
      <div className="border-b border-border px-4 py-3">
        <h3 className="font-heading text-sm font-semibold">{title}</h3>
      </div>
      <div className="p-4 text-sm">{children}</div>
    </TableCard>
  );
}

const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export default async function ComplaintPage({ params }: PageProps<"/admin/complaints/[id]">) {
  const user = await requirePermission("complaints.view");
  const { id } = await params;
  const [c, history] = await Promise.all([getComplaint(id), getComplaintHistory(id)]);
  if (!c) notFound();
  const may = { manage: can(user.role, "complaints.manage"), decide: can(user.role, "complaints.decide"), order: can(user.role, "orders.view") };
  const items = Array.isArray(c.items) ? (c.items as { orderItemId: string; productName: string; productSku: string; quantity: number }[]) : [];
  const hours = hoursAfterDelivery(c.deliveredAt, c.createdAt);
  const decidable = DECIDABLE_STATUSES.includes(c.status as ComplaintStatusKey);
  const last10 = (s: string) => s.replace(/\D/g, "").slice(-10);
  const contactDiffers =
    last10(c.contactPhone) !== last10(c.order.shipPhone) && (!c.contactEmail || c.contactEmail.toLowerCase() !== c.order.shipEmail.toLowerCase());

  return (
    <>
      <PageHeader
        title={`Report ${c.reference}`}
        description={`Reported ${formatDateTime(c.createdAt)} for order ${c.order.orderNumber}`}
        actions={
          <>
            {c.order.isDemo && <Pill tone="orange">Demo order</Pill>}
            <ComplaintTypeBadge type={c.type} />
            <ComplaintStatusBadge status={c.status} />
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/complaints">
                <ArrowLeft /> Reports
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {(c.needsManualReview || c.reportedLate) && (
            <div role="note" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
              <p className="font-semibold">Needs a closer look</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-text-muted">
                {c.reportedLate && <li>Reported {hours} hours after the recorded delivery (the policy asks for {DAMAGE_REPORT_HOURS}). This alone is not a reason to reject.</li>}
                {!c.deliveredAt && <li>The order had no recorded delivery date when this was reported.</li>}
                {c.needsManualReview && <li>Flagged for manual or statutory review. Consider the customer&apos;s rights under the Consumer Protection Act, 2019.</li>}
              </ul>
            </div>
          )}

          <Card title="What the customer reported">
            <p className="whitespace-pre-wrap">{c.description}</p>
            {items.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-border pt-3 text-text-muted">
                {items.map((i) => (
                  <li key={i.orderItemId}>
                    {i.productName} · {i.productSku} · ×{i.quantity}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={`Evidence (${c.evidence.length})`}>
            {c.evidence.length === 0 ? (
              <p className="text-text-muted">No photos or videos yet. An unboxing video is not required; ask the customer for photos if you need them.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {c.evidence.map((e) => (
                  <li key={e.id} className="overflow-hidden rounded-lg border border-border">
                    {e.kind === "PHOTO" ? (
                      <a href={`/api/admin/complaints/evidence/${e.id}`} target="_blank" rel="noopener noreferrer" className="block bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element -- private file streamed by an admin-only route, never optimised or cached */}
                        <img src={`/api/admin/complaints/evidence/${e.id}`} alt={`Customer photo ${e.id.slice(-4)}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                      </a>
                    ) : (
                      <a
                        href={`/api/admin/complaints/evidence/${e.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex aspect-[4/3] flex-col items-center justify-center gap-2 bg-muted text-sm hover:text-brand"
                      >
                        <PlayCircle className="size-8" aria-hidden="true" />
                        Open video{e.durationSec ? ` (${Math.round(e.durationSec)} s)` : ""}
                      </a>
                    )}
                    <p className="px-2 py-1.5 text-xs text-text-muted">
                      {e.kind === "PHOTO" ? "Photo" : "Video"} · {e.format.toUpperCase()} · {size(e.bytes)} · {formatDateTime(e.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-text-muted">Files are private. Each opening is recorded in the audit log. Video links stop working after ten minutes.</p>
          </Card>

          <Card title="Internal notes">
            {c.notes.length === 0 ? (
              <p className="text-text-muted">No notes yet.</p>
            ) : (
              <ol className="space-y-3">
                {c.notes.map((n) => (
                  <li key={n.id}>
                    <p className="whitespace-pre-wrap">{n.body}</p>
                    <p className="text-xs text-text-muted">
                      {n.author?.name ?? "Removed account"} · {formatDateTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {may.manage && (
              <div className="mt-4 border-t border-border pt-4">
                <ComplaintNoteForm complaintId={c.id} />
              </div>
            )}
          </Card>

          <Card title="History">
            {history.length === 0 ? (
              <p className="text-text-muted">No changes recorded yet.</p>
            ) : (
              <ol className="space-y-2">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                    <span>
                      {h.summary}
                      {h.result !== "SUCCESS" && <span className="ml-1 text-xs text-danger">({h.result.toLowerCase()})</span>}
                    </span>
                    <span className="text-xs text-text-muted">
                      {h.actorName ?? "Customer"} · {formatDateTime(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Decision">
            {c.decidedAt ? (
              <div className="space-y-1.5">
                <ComplaintStatusBadge status={c.status} />
                {c.resolution && <p>Resolution: {RESOLUTION_LABELS[c.resolution as ResolutionKey]}</p>}
                <p className="whitespace-pre-wrap text-text-muted">{c.decisionReason}</p>
                <p className="text-xs text-text-muted">
                  {c.decidedBy?.name ?? "Removed account"} · {formatDateTime(c.decidedAt)}
                </p>
              </div>
            ) : (
              <p className="text-text-muted">No decision yet.</p>
            )}
            {may.decide && decidable && (
              <div className="mt-4 border-t border-border pt-4">
                <ComplaintDecisionForm key={c.status} complaintId={c.id} current={c.status} reportedLate={c.reportedLate} />
              </div>
            )}
            {!may.decide && decidable && <p className="mt-3 text-xs text-text-muted">An Admin or Super Admin records the decision.</p>}
          </Card>

          {may.manage && (
            <Card title="Status">
              <div className="space-y-3">
                {/* keyed by status: the choices change after every save */}
                <ComplaintStatusForm key={c.status} complaintId={c.id} current={c.status} />
                <ManualReviewToggle complaintId={c.id} needed={c.needsManualReview} />
              </div>
            </Card>
          )}

          <Card title="Customer contact">
            <p className="font-medium">{c.contactName}</p>
            <p className="text-text-muted">{c.contactPhone}</p>
            {c.contactEmail && <p className="text-text-muted">{c.contactEmail}</p>}
            {contactDiffers && (
              <p role="note" className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs">
                These details differ from the order ({c.order.shipPhone}
                {c.order.shipEmail ? `, ${c.order.shipEmail}` : ""}). Before acting, confirm with the customer on the order&apos;s own phone or email.
              </p>
            )}
          </Card>

          <Card title="Order">
            <div className="space-y-1.5">
              <p>
                {may.order ? (
                  <Link href={`/admin/orders/${c.order.id}`} className="font-medium text-brand hover:underline">
                    {c.order.orderNumber}
                  </Link>
                ) : (
                  <span className="font-medium">{c.order.orderNumber}</span>
                )}{" "}
                <OrderStatusBadge status={c.order.status} />
              </p>
              <p className="text-text-muted">Placed {formatDateTime(c.order.createdAt)} · {formatINR(c.order.total)}</p>
              <p className="text-text-muted">Delivered: {c.deliveredAt ? formatDateTime(c.deliveredAt) : "not recorded"}</p>
              <p className="text-text-muted">
                Policy accepted: {c.order.policyAcceptedAt ? `${formatDateTime(c.order.policyAcceptedAt)} (version ${c.order.policyVersion})` : "not recorded (older order)"}
              </p>
              <p className="text-text-muted">Compatibility confirmed: {c.order.fitmentConfirmedAt ? formatDateTime(c.order.fitmentConfirmedAt) : "not asked or not recorded"}</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
