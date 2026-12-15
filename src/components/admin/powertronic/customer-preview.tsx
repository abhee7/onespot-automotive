// "What customers see" for one fitment record and its listing product — driven by the shared storefront rules in
// constants.ts (customerFitmentView, customerGeneration, customerPrice, customerMrp, isListingPublic).
import { CheckCircle2, CircleHelp, Cpu, EyeOff, XCircle } from "lucide-react";
import { formatINR } from "@/lib/format";
import {
  MRP_LABEL,
  PRICE_ON_REQUEST,
  customerFitmentView,
  customerGeneration,
  customerMrp,
  customerPrice,
  generationLabel,
  isListingPublic,
  type FitmentStatusValue,
  type ListingState,
} from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";

export type PreviewInput = {
  status: FitmentStatusValue;
  isActive: boolean;
  lastVerifiedAt: Date | string | null;
  generationStatus: string;
  referenceMrp: number | null;
  mrpVerification: string;
  /** The listing product as stored (null = no listing yet). */
  listing: ListingState | null;
  modelLine: string;
};

const TONE = {
  verified: "border-success/30 bg-success/10 text-success",
  pending: "border-warning/30 bg-warning/10 text-warning",
  unavailable: "border-danger/30 bg-danger/10 text-danger",
} as const;

export function CustomerPreview({ input, compact }: { input: PreviewInput; compact?: boolean }) {
  const view = customerFitmentView(input);
  const generation = customerGeneration(input.generationStatus);
  const listingPublic = isListingPublic(input.listing);
  const price = customerPrice(input.listing);
  const mrp = customerMrp({ referenceMrp: input.referenceMrp, mrpVerification: input.mrpVerification });

  if (!view.visible) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-dashed border-line p-3 text-sm text-text-muted">
        <EyeOff className="mt-0.5 size-4 shrink-0" />
        <span>Hidden — this record is inactive, so customers never see it.</span>
      </div>
    );
  }

  const Icon = view.tone === "verified" ? CheckCircle2 : view.tone === "pending" ? CircleHelp : XCircle;
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface-2/40 p-3 text-sm">
      {!compact && <p className="truncate font-medium">{input.modelLine}</p>}
      <div className="flex flex-wrap gap-1.5">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold", TONE[view.tone])}>
          <Icon className="size-3.5" /> {view.label}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
            generation ? "border-success/30 bg-success/10 text-success" : "border-warning/30 bg-warning/10 text-warning",
          )}
        >
          <Cpu className="size-3.5" /> {generation ? generationLabel(generation) : `Generation: ${generationLabel(null)}`}
        </span>
      </div>
      <p className="text-text-muted">{view.explanation}</p>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line pt-2">
        {view.available ? (
          price ? (
            <span className="font-heading text-lg font-bold">{formatINR(price)}</span>
          ) : (
            <span className="text-text-muted">{PRICE_ON_REQUEST}</span>
          )
        ) : (
          <span className="text-text-muted">Not available to order</span>
        )}
        {mrp ? (
          <span className="text-xs text-text-muted">
            {MRP_LABEL}: {formatINR(mrp)}
          </span>
        ) : null}
      </div>
      {!compact && (
        <ul className="list-disc space-y-0.5 pl-4 text-xs text-text-muted">
          <li>
            Product page:{" "}
            {listingPublic ? "published — customers can open and order this listing." : input.listing ? "not public (needs PUBLISHED + active + an approved price above ₹0)." : "no listing product yet."}
          </li>
          <li>Onespot price is shown only on a public listing with an approved price{input.listing && input.listing.price > 0 && !input.listing.priceApproved ? " — current price is not approved yet" : ""}.</li>
          <li>Generation is shown only when V3 or V4 is verified; anything else reads “{generationLabel(null)}”.</li>
          <li>The PDF MRP is hidden when it differs from the official website{input.mrpVerification === "DIFFERS_FROM_OFFICIAL" ? " — it differs, so no MRP is shown" : ""}.</li>
        </ul>
      )}
    </div>
  );
}
