import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guards";

export default async function LegacyMotorcyclesPage() {
  await requirePermission("taxonomy.edit");
  redirect("/admin/motorcycles");
}