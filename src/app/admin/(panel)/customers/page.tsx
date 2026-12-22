import type { Metadata } from "next";
import Link from "next/link";
import { EmptyRow, PageHeader, Pagination, Pill, TableCard } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { formatDate, formatINR } from "@/lib/format";
import { listCustomers } from "@/services/admin/customers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requirePermission("customers.view");
  const sp = await searchParams;
  const { items, page, pageCount, total } = await listCustomers(sp);
  return (
    <>
      <PageHeader title="Customers" description="People who have placed orders or sent enquiries. Totals leave out cancelled orders, and demo orders once the store takes real ones." />
      <FilterBar searchPlaceholder="Search name, email or phone…" />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Total spent</TableHead>
              <TableHead>Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={5} message="No customers found." />}
            {items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/admin/customers/${c.id}`} className="font-medium hover:text-brand">
                    {c.name}
                  </Link>
                  {c.isSample && (
                    <span className="ml-1.5">
                      <Pill tone="gray">Sample</Pill>
                    </span>
                  )}
                  <p className="text-xs text-text-muted">{c.email}</p>
                </TableCell>
                <TableCell className="text-text-muted">{c.phone || "—"}</TableCell>
                <TableCell className="text-right">{c.orders}</TableCell>
                <TableCell className="text-right font-heading">{formatINR(c.spent)}</TableCell>
                <TableCell className="text-text-muted">{formatDate(c.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination basePath="/admin/customers" params={sp} page={page} pageCount={pageCount} total={total} />
      </TableCard>
    </>
  );
}
