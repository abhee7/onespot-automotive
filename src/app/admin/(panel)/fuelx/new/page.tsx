import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { FuelxForm } from "@/components/admin/fuelx/fuelx-form";
import { FuelxCrumb } from "@/components/admin/fuelx/ui";
import { requirePermission } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listAllManufacturers } from "@/services/admin/fuelx";
import { EMPTY_FUELX_RECORD } from "@/validations/fuelx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add FuelX record" };

export default async function NewFuelxPage() {
  await requirePermission("catalogue.edit");
  const manufacturers = await listAllManufacturers(db);
  return (
    <>
      <PageHeader title="Add FuelX record" description="One motorcycle, one configuration and one FuelX product. Only add what an official source or the manufacturer states." />
      <FuelxCrumb />
      <div className="max-w-3xl">
        <FuelxForm id={null} initial={EMPTY_FUELX_RECORD} manufacturers={manufacturers} />
      </div>
    </>
  );
}
