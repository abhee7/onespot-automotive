import type { Metadata } from "next";
import { PageHeader, Pagination } from "@/components/admin/common";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { EnquiryList } from "@/components/admin/enquiry-list";
import { FilterBar } from "@/components/admin/filter-bar";
import { requirePermission } from "@/lib/auth/guards";
import { listEnquiries } from "@/services/admin/enquiries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Enquiries" };

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  await requirePermission("enquiries.manage");
  const sp = await searchParams;
  const { items, page, pageCount, total } = await listEnquiries(sp);
  const rows = items.map((e) => ({
    id: e.id,
    type: e.type,
    status: e.status,
    name: e.name,
    email: e.email,
    phone: e.phone,
    subject: e.subject,
    message: e.message,
    bikeModel: e.bikeModel,
    adminNote: e.adminNote,
    isSample: e.isSample,
    createdAt: e.createdAt.toISOString(),
    product: e.product,
    customer: e.customer,
  }));
  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Messages and product enquiries from the storefront. Click a row to view and respond."
        actions={<AutoRefresh signals={[{ value: total, message: "New enquiry received — {n} new" }]} />}
      />
      <FilterBar
        searchPlaceholder="Search name, email, message…"
        filters={[
          { name: "type", label: "Type", options: ["PRODUCT", "CONTACT", "MODIFICATION", "WHATSAPP"].map((t) => ({ value: t, label: t.charAt(0) + t.slice(1).toLowerCase() })) },
          { name: "status", label: "Status", options: [{ value: "NEW", label: "New" }, { value: "IN_PROGRESS", label: "In progress" }, { value: "RESOLVED", label: "Resolved" }, { value: "CLOSED", label: "Closed" }] },
        ]}
      />
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--admin-shadow)]">
        <EnquiryList items={rows} />
        <Pagination basePath="/admin/enquiries" params={sp} page={page} pageCount={pageCount} total={total} />
      </div>
    </>
  );
}
