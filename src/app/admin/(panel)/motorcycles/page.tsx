import type { Metadata } from "next";
import Link from "next/link";
import { MotorcycleBrandsManager } from "@/components/admin/motorcycle-brands-manager";
import { MotorcyclesManager } from "@/components/admin/motorcycles-manager";
import { PageHeader } from "@/components/admin/common";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import { listMotorcycleBrands, listMotorcycleModels, listSegments } from "@/services/admin/motorcycles";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Motorcycles" };

export default async function MotorcyclesPage({ searchParams }: PageProps<"/admin/motorcycles">) {
  const user = await requirePermission("taxonomy.edit");
  const canDelete = can(user.role, "products.delete");
  const sp = await searchParams;
  const tab = first(sp.tab) === "brands" ? "brands" : "models";
  const brands = await listMotorcycleBrands();
  const tabLink = (t: string, label: string, href: string) => (
    <Link href={href} className={cn("border-b-2 px-3 py-2 text-sm font-medium", tab === t ? "border-brand text-foreground" : "border-transparent text-text-muted hover:text-foreground")}>
      {label}
    </Link>
  );
  return (
    <>
      <PageHeader title="Motorcycles" description="Manufacturers and models used for compatibility and the Shop by Bike selector." />
      <div className="mb-4 flex gap-1 border-b border-border" role="navigation" aria-label="Motorcycle views">
        {tabLink("models", `Models`, "/admin/motorcycles")}
        {tabLink("brands", `Brands (${brands.length})`, "/admin/motorcycles?tab=brands")}
      </div>
      {tab === "brands" ? (
        <MotorcycleBrandsManager items={brands} canDelete={canDelete} />
      ) : (
        <ModelsTab sp={sp} brands={brands} canDelete={canDelete} />
      )}
    </>
  );
}

async function ModelsTab({ sp, brands, canDelete }: { sp: Record<string, string | string[] | undefined>; brands: Awaited<ReturnType<typeof listMotorcycleBrands>>; canDelete: boolean }) {
  const [items, segments] = await Promise.all([listMotorcycleModels(sp), listSegments()]);
  return <MotorcyclesManager items={items} brands={brands.map((b) => ({ id: b.id, name: b.name }))} segments={segments} canDelete={canDelete} />;
}
