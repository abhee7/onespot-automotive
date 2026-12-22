import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/common";
import { ManufacturersManager } from "@/components/admin/powertronic/manufacturers-manager";
import { PowertronicNav } from "@/components/admin/powertronic/ui";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { listPowertronicManufacturers } from "@/services/admin/powertronic";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PowerTRONIC manufacturers" };

export default async function PowertronicManufacturersPage({ searchParams }: PageProps<"/admin/powertronic/manufacturers">) {
  const user = await requirePermission("catalogue.view");
  const sp = await searchParams;
  const all = first(sp.all) === "1";
  const items = await listPowertronicManufacturers(db, all);
  return (
    <>
      <PageHeader
        title="PowerTRONIC manufacturers"
        description="Motorcycle manufacturers with PowerTRONIC records. They are the same manufacturers used by Shop by Bike, so a manufacturer with motorcycles or records can never be deleted."
      />
      <PowertronicNav active="manufacturers" />
      <p className="mb-3 text-sm text-text-muted">
        {all ? "Showing every motorcycle manufacturer. " : "Showing manufacturers that have PowerTRONIC records. "}
        <Link href={all ? "/admin/powertronic/manufacturers" : "/admin/powertronic/manufacturers?all=1"} className="text-brand hover:underline">
          {all ? "Show only manufacturers with records" : "Show all manufacturers"}
        </Link>
      </p>
      <ManufacturersManager items={items} canDelete={can(user.role, "products.delete")} />
    </>
  );
}
