import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { FitmentForm } from "@/components/admin/powertronic/fitment-form";
import { PowertronicNav } from "@/components/admin/powertronic/ui";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { getFitmentFormOptions } from "@/services/admin/powertronic";
import { first } from "@/services/admin/util";
import { EMPTY_FITMENT } from "@/validations/powertronic";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add PowerTRONIC record" };

export default async function NewFitmentPage({ searchParams }: PageProps<"/admin/powertronic/new">) {
  const user = await requirePermission("catalogue.edit");
  const sp = await searchParams;
  const options = await getFitmentFormOptions(db);
  const mfr = first(sp.mfr);
  const initial = { ...EMPTY_FITMENT, manufacturerId: mfr && options.manufacturers.some((m) => m.id === mfr) ? mfr : "" };
  return (
    <>
      <PageHeader title="Add motorcycle record" description="A new PowerTRONIC fitment record. It starts as Needs verification unless you have official proof." />
      <PowertronicNav active="records" />
      <FitmentForm id={null} initial={initial} options={options} isAdmin={can(user.role, "catalogue.approve")} />
    </>
  );
}
