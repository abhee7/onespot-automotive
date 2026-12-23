"use client";

import { AlertTriangle, BadgeCheck, CircleHelp, XCircle, Zap } from "lucide-react";
import { findFit } from "@/components/bike/fit";
import { selectActiveBike, useGarage } from "@/lib/stores/garage";
import { cn } from "@/lib/utils";
import type { LineFitInfo } from "./use-cart-validation";

type Tone = "ok" | "warn" | "bad" | "info";
const TONE: Record<Tone, string> = {
  ok: "text-success",
  warn: "text-warning",
  bad: "text-danger",
  info: "text-text-muted",
};
const ICON = { ok: BadgeCheck, warn: AlertTriangle, bad: XCircle, info: CircleHelp } as const;

function Line({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const Icon = ICON[tone];
  return (
    <p className={cn("mt-2 flex items-start gap-2 text-[0.8125rem] leading-5", TONE[tone])}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Compatibility status of one cart line. Only says "fits" when the fitment is verified; anything else is shown as
 * unverified or not listed, never as compatible.
 */
export function LineFitStatus({ info }: { info: LineFitInfo | undefined }) {
  const bike = useGarage(selectActiveBike);
  if (!info) return null;
  const { fitment, electrical } = info;
  const parts: React.ReactNode[] = [];

  if (fitment?.kind === "listing") {
    parts.push(
      // Neutral, not green: the listing is verified for its own motorcycle, which may not be the customer's.
      <Line key="for" tone={fitment.verified ? "info" : "warn"}>
        Made for {fitment.motorcycle} only.{" "}
        {fitment.verified
          ? "Listing verified by the manufacturer. Make sure this is your exact motorcycle."
          : "Fitment not yet verified for this listing. Please ask us to confirm it before ordering."}
      </Line>,
    );
  } else if (fitment?.kind === "list") {
    if (bike) {
      const match = findFit(fitment.rows, bike.motorcycleSlug, bike.year);
      const yours = `${bike.brandName} ${bike.model} ${bike.year}`;
      parts.push(
        match ? (
          match.verified ? (
            <Line key="fit" tone="ok">Verified fit for your {yours}.</Line>
          ) : (
            <Line key="fit" tone="warn">Listed for your {yours}, but the fitment is not verified. Please confirm with us.</Line>
          )
        ) : (
          <Line key="fit" tone="bad">Not listed for your {yours}. Check before ordering.</Line>
        ),
      );
    } else {
      const names = [...new Set(fitment.rows.map((r) => `${r.brandName} ${r.model}`))];
      parts.push(
        <Line key="fit" tone="info">
          Listed for selected motorcycles only ({names.slice(0, 2).join(", ")}
          {names.length > 2 ? ` and ${names.length - 2} more` : ""}). Check your make, model, variant and year.
        </Line>,
      );
    }
  }
  if (electrical) {
    parts.push(
      <p key="el" className="mt-2 flex items-start gap-2 text-[0.8125rem] leading-5 text-text-muted">
        <Zap className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
        <span>Electrical part: professional installation recommended.</span>
      </p>,
    );
  }
  return parts.length ? <div data-testid="line-fit">{parts}</div> : null;
}
