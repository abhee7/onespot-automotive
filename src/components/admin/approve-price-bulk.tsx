"use client";

import { BadgeIndianRupee } from "lucide-react";
import { approveSourcePricesAction } from "@/actions/admin/catalogue";
import type { BulkActionDef } from "./bulk-actions";
import { runConfirmed } from "./reauth";

/**
 * Bulk "Approve source price" — sets the Onespot selling price to the supplier's published price (per variant),
 * MRP to the supplier's compare-at price when higher, and marks the price approved. Needs catalogue.approve.
 * Products already approved or with a manually set price are skipped and listed. Every change is price-logged.
 */
export function approveSourcePriceDef(productIds: string[], isAdmin: boolean): BulkActionDef | null {
  if (!isAdmin) return null;
  const n = productIds.length;
  return {
    key: "approve-source-price",
    label: "Approve source price",
    icon: <BadgeIndianRupee />,
    variant: "outline",
    disabled: n === 0,
    disabledReason: "Select imported products first.",
    confirmTitle: `Approve the source price for ${n} product${n === 1 ? "" : "s"}?`,
    confirmBody:
      "Sets each product's Onespot selling price to the supplier's published price (per variant) and its MRP to the supplier's compare-at price when higher, then marks the price as approved. Products that already have an approved or manually set price are skipped. Every change is recorded in price history. Products still need an uploaded image and a review before they can be published.",
    run: async () => {
      const r = await runConfirmed(() => approveSourcePricesAction(productIds));
      if (!r.ok) return { ok: 0, failed: 0, summary: r.error, error: r.error };
      const d = r.data;
      return {
        ok: d.approved,
        failed: d.skipped.length,
        summary: `${d.approved} price${d.approved === 1 ? "" : "s"} approved, ${d.skipped.length} skipped`,
        details: d.skipped.map((s) => `${s.name}: ${s.reason}`),
      };
    },
  };
}
