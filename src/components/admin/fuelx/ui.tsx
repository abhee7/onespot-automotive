// Presentational helpers for Admin > ECU & Fuel Management (server- and client-safe: no hooks).
import Link from "next/link";
import { Pill } from "@/components/admin/common";
import { EVIDENCE_LABEL, type EvidenceKind } from "@/lib/ecu/evidence";
import { LINES, type ProductLine } from "@/lib/ecu/families";
import { cn } from "@/lib/utils";

const SHORT_EVIDENCE: Record<EvidenceKind, string> = {
  PRODUCT_PAGE: "Product page",
  INSTALLATION_MANUAL: "Manual",
  CALIBRATION_MAP: "Map",
  MANUFACTURER_CONFIRMATION: "Confirmed",
  OWNER_PDF: "Price list",
  UNVERIFIED: "Unverified",
};
const PROVING: readonly string[] = ["PRODUCT_PAGE", "INSTALLATION_MANUAL", "MANUFACTURER_CONFIRMATION"];

export function EvidencePill({ kind, short }: { kind: string; short?: boolean }) {
  const k = kind as EvidenceKind;
  return (
    <Pill tone={PROVING.includes(kind) ? "green" : kind === "UNVERIFIED" ? "amber" : "gray"} className="whitespace-nowrap">
      {(short ? SHORT_EVIDENCE[k] : EVIDENCE_LABEL[k]) ?? kind}
    </Pill>
  );
}

export const IMAGE_STATE_LABEL = { uploaded: "Uploaded", authorized: "Authorised, not uploaded", pending: "Permission pending", none: "No photo" } as const;

export function ImageStatePill({ state }: { state: keyof typeof IMAGE_STATE_LABEL }) {
  return (
    <Pill tone={state === "uploaded" ? "green" : state === "authorized" ? "blue" : state === "pending" ? "amber" : "gray"} className="whitespace-nowrap">
      {IMAGE_STATE_LABEL[state]}
    </Pill>
  );
}

export function LinePill({ line }: { line: ProductLine }) {
  return (
    <Pill tone={line === "FUELX_LITE" ? "blue" : line === "FUELX_PRO_PLUS" ? "violet" : "gray"} className="whitespace-nowrap">
      {LINES[line].name}
    </Pill>
  );
}

/** Row of links shaped like the sub-navigation of the PowerTRONIC screens. */
export function TabLinks({ label, tabs }: { label: string; tabs: { href: string; label: string; active?: boolean; count?: number }[] }) {
  return (
    <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-border" aria-label={label}>
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", t.active ? "border-brand text-foreground" : "border-transparent text-text-muted hover:text-foreground")}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-xs opacity-80">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function FuelxCrumb() {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-xs text-text-muted">
      ECU &amp; Fuel Management <span aria-hidden>›</span>{" "}
      <Link href="/admin/fuelx" className="hover:text-brand">
        FuelX
      </Link>
    </nav>
  );
}

/** FuelX / PowerTRONIC switch on the screens that exist for both products. */
export function FamilyTabs({ page, active }: { page: "images" | "history" | "duplicates"; active: "fuelx" | "powertronic" }) {
  return (
    <TabLinks
      label="Product family"
      tabs={[
        { href: `/admin/fuelx/${page}`, label: "FuelX", active: active === "fuelx" },
        { href: page === "duplicates" ? "/admin/fuelx/duplicates?family=powertronic" : `/admin/powertronic/${page}`, label: "PowerTRONIC", active: active === "powertronic" },
      ]}
    />
  );
}
