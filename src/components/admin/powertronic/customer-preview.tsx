// "What customers see" for one fitment record — driven by the shared storefront rules in constants.ts.
import { CheckCircle2, CircleHelp, EyeOff, XCircle } from "lucide-react";
import { formatINR } from "@/lib/format";
import { customerFitmentView, customerMrp, customerPrice, type FitmentStatusValue } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";

export type PreviewInput = {
  status: FitmentStatusValue;
  isActive: boolean;
  lastVerifiedAt: Date | string | null;
  onespotPrice: number | null;
  priceApproved: boolean;
  referenceMrp: number | null;
  mrpConfirmedAt: Date | string | null;
  modelLine: string;
};

const TONE = {
  verified: "border-success/30 bg-success/10 text-success",
  pending: "border-warning/30 bg-warning/10 text-warning",
  unavailable: "border-danger/30 bg-danger/10 text-danger",
} as const;

export function CustomerPreview({ input, compact }: { input: PreviewInput; compact?: boolean }) {
  const view = customerFitmentView(input);
  const price = customerPrice(input);
  const mrp = customerMrp(input);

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
      <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold", TONE[view.tone])}>
        <Icon className="size-3.5" /> {view.label}
      </span>
      <p className="text-text-muted">{view.explanation}</p>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line pt-2">
        {view.available ? (
          price ? (
            <>
              <span className="font-heading text-lg font-bold">{formatINR(price)}</span>
              {mrp && mrp > price && <span className="text-text-muted line-through">{formatINR(mrp)}</span>}
            </>
          ) : (
            <span className="text-text-muted">Price on enquiry{mrp ? ` · MRP ${formatINR(mrp)}` : ""}</span>
          )
        ) : (
          <span className="text-text-muted">Not available to order</span>
        )}
      </div>
      {!compact && (
        <ul className="list-disc space-y-0.5 pl-4 text-xs text-text-muted">
          <li>Onespot price is shown only when set and approved{input.onespotPrice && !input.priceApproved ? " — current price is not approved yet" : ""}.</li>
          <li>Reference MRP is shown only once confirmed against an official source{input.referenceMrp && !input.mrpConfirmedAt ? " — not confirmed yet" : ""}.</li>
        </ul>
      )}
    </div>
  );
}
