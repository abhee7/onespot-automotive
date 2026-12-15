// Presentational helpers for the PowerTRONIC admin screens (server- and client-safe: no hooks).
import Link from "next/link";
import { Pill } from "@/components/admin/common";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { FITMENT_SOURCE_LABEL, FITMENT_STATUS_LABEL, type FitmentSourceTypeValue, type FitmentStatusValue } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import {
  ECU_GENERATION_LABEL,
  IMAGE_MATCH_LABEL,
  LISTING_STATUS_LABEL,
  MRP_VERIFICATION_LABEL,
  type EcuGenerationStatusValue,
  type ImageMatchStatusValue,
  type MrpVerificationValue,
} from "@/validations/powertronic";

type Tone = "green" | "amber" | "blue" | "red" | "gray" | "orange";

const GENERATION_TONE: Record<EcuGenerationStatusValue, Tone> = {
  V3_VERIFIED: "green",
  V4_VERIFIED: "green",
  MULTIPLE_VERSIONS: "blue",
  NEEDS_MANUFACTURER_CONFIRMATION: "amber",
  NOT_FOUND_ON_OFFICIAL_SITE: "red",
};

export function GenerationPill({ status, className }: { status: string; className?: string }) {
  const s = status as EcuGenerationStatusValue;
  return (
    <Pill tone={GENERATION_TONE[s] ?? "gray"} className={cn("whitespace-nowrap", className)}>
      {ECU_GENERATION_LABEL[s] ?? status}
    </Pill>
  );
}

/** Listing product status; `null` = no listing product yet. */
export function ListingStatusPill({ status, className }: { status: string | null | undefined; className?: string }) {
  if (!status) return <span className={cn("whitespace-nowrap text-xs text-text-muted", className)}>No listing</span>;
  const label = LISTING_STATUS_LABEL[status as keyof typeof LISTING_STATUS_LABEL] ?? status;
  return (
    <Pill tone={status === "PUBLISHED" ? "green" : status === "ARCHIVED" ? "red" : "gray"} className={cn("whitespace-nowrap", className)}>
      {label}
    </Pill>
  );
}

export function MrpVerificationPill({ value, className }: { value: string; className?: string }) {
  const v = value as MrpVerificationValue;
  return (
    <Pill tone={v === "MATCHES_OFFICIAL" ? "green" : v === "DIFFERS_FROM_OFFICIAL" ? "orange" : "gray"} className={cn("whitespace-nowrap", className)}>
      {MRP_VERIFICATION_LABEL[v] ?? value}
    </Pill>
  );
}

export function ImageMatchPill({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return <span className={cn("whitespace-nowrap text-xs text-text-muted", className)}>Not checked</span>;
  const v = value as ImageMatchStatusValue;
  return (
    <Pill tone={v === "EXACT_BIKE_PHOTO" ? "green" : v === "IMAGE_NOT_FOUND" ? "red" : "blue"} className={cn("whitespace-nowrap", className)}>
      {IMAGE_MATCH_LABEL[v] ?? value}
    </Pill>
  );
}

const STATUS_TONE: Record<FitmentStatusValue, "green" | "amber" | "blue" | "red" | "gray"> = {
  OFFICIALLY_VERIFIED: "green",
  NEEDS_VERIFICATION: "amber",
  SOURCE_DOCUMENT: "blue",
  DISCONTINUED: "gray",
  NOT_CURRENTLY_SUPPORTED: "red",
};

export function FitmentStatusPill({ status, className }: { status: string; className?: string }) {
  const s = status as FitmentStatusValue;
  return (
    <Pill tone={STATUS_TONE[s] ?? "gray"} className={cn("whitespace-nowrap", className)}>
      {FITMENT_STATUS_LABEL[s] ?? status}
    </Pill>
  );
}

export function sourceLabel(t: string): string {
  return FITMENT_SOURCE_LABEL[t as FitmentSourceTypeValue] ?? t;
}

const FIELD_LABEL: Record<string, string> = {
  created: "Created",
  manufacturer: "Manufacturer",
  modelName: "Model",
  variant: "Variant",
  yearLabel: "Year label",
  ecuVersion: "ECU version",
  referenceMrp: "Reference MRP",
  mrpConfirmedAt: "MRP confirmed",
  onespotPrice: "Onespot price",
  priceApproved: "Price approved",
  status: "Status",
  sourceType: "Source type",
  sourceRef: "Source reference",
  sourceUrl: "Source URL",
  lastVerifiedAt: "Last verified",
  adminNotes: "Admin notes",
  isActive: "Active",
  motorcycle: "Shop by Bike model",
  motorcycleId: "Shop by Bike model",
  manufacturerId: "Manufacturer",
  verifiedById: "Verified by",
  years: "Years",
  yearFrom: "Year from",
  yearTo: "Year to",
  ref: "Ref",
  generationStatus: "ECU generation",
  generationSourceUrls: "Generation sources",
  generationNotes: "Generation notes",
  generationCheckedAt: "Generation checked",
  officialProductUrl: "Official product page",
  listingStatus: "Listing status",
  mrpVerification: "MRP verification",
  officialMrp: "Official MRP",
  imageMatchStatus: "Image match",
  discrepancyNotes: "Discrepancy notes",
  pdfFile: "PDF file",
  pdfPage: "PDF page",
  pdfManufacturerText: "PDF manufacturer text",
  pdfModelText: "PDF model text",
  pdfYearText: "PDF year text",
  pdfPrintedText: "PDF printed text",
  priceExtractedAt: "Price extracted",
  currency: "Currency",
  evidence: "Evidence added",
  duplicateReview: "Duplicate review",
  listingProduct: "Listing",
};

/** Wording that differs for FuelX: it has no MRP, and its variant says which sensors or market the kit is for. */
const FUELX_FIELD_LABEL: Record<string, string> = { officialMrp: "Official store price", variant: "Variant / sensor configuration", isActive: "Shown to customers" };

export function changeFieldLabel(field: string, family: "powertronic" | "fuelx" = "powertronic"): string {
  return (family === "fuelx" ? FUELX_FIELD_LABEL[field] : undefined) ?? FIELD_LABEL[field] ?? field;
}

/** Human form of a stored PerformanceFitmentChange value. */
export function formatChangeValue(field: string, v: string | null): string {
  if (v === null || v === "") return "—";
  if (field === "duplicateReview") return v.startsWith("KEPT_BOTH") ? "Reviewed, both kept" : "Opened again";
  if (field === "generationStatus") return ECU_GENERATION_LABEL[v as EcuGenerationStatusValue] ?? v;
  if (field === "mrpVerification") return MRP_VERIFICATION_LABEL[v as MrpVerificationValue] ?? v;
  if (field === "imageMatchStatus") return IMAGE_MATCH_LABEL[v as ImageMatchStatusValue] ?? v;
  if (field === "listingStatus") return LISTING_STATUS_LABEL[v as keyof typeof LISTING_STATUS_LABEL] ?? v;
  if (field === "generationCheckedAt") return formatDateTime(v);
  if (field === "onespotPrice" || field === "referenceMrp" || field === "officialMrp") return Number.isFinite(Number(v)) ? formatINR(Number(v)) : v;
  if (field === "priceApproved" || field === "isActive") return v === "true" ? "Yes" : v === "false" ? "No" : v;
  if (field === "mrpConfirmedAt") return `Confirmed ${formatDateTime(v)}`;
  if (field === "lastVerifiedAt") return formatDate(v);
  if (field === "status") return FITMENT_STATUS_LABEL[v as FitmentStatusValue] ?? v;
  if (field === "sourceType") return sourceLabel(v);
  return v;
}

export function Money({ value, empty = "—" }: { value: number | null | undefined; empty?: string }) {
  return value && value > 0 ? <span className="font-heading tabular-nums">{formatINR(value)}</span> : <span className="text-text-muted">{empty}</span>;
}

// Sub-navigation shared by every PowerTRONIC admin screen.
const NAV = [
  { key: "records", href: "/admin/powertronic", label: "Records" },
  { key: "manufacturers", href: "/admin/powertronic/manufacturers", label: "Manufacturers" },
  { key: "images", href: "/admin/powertronic/images", label: "Images" },
  { key: "import", href: "/admin/powertronic/import", label: "Import & sync" },
  { key: "history", href: "/admin/powertronic/history", label: "Import & change history" },
] as const;

export function PowertronicNav({ active }: { active: (typeof NAV)[number]["key"] | "detail" }) {
  return (
    <div className="mb-4">
      <nav aria-label="Breadcrumb" className="mb-1 text-xs text-text-muted">
        ECU &amp; Fuel Management <span aria-hidden>›</span>{" "}
        <Link href="/admin/powertronic" className="hover:text-brand">
          PowerTRONIC
        </Link>
      </nav>
      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="PowerTRONIC sections">
        {NAV.map((n) => (
          <Link
            key={n.key}
            href={n.href}
            aria-current={active === n.key ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
              active === n.key ? "border-brand text-foreground" : "border-transparent text-text-muted hover:text-foreground",
            )}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Small "Card" with a header used on detail/history pages. */
export function Panel({ title, description, action, children, className }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-xl bg-card shadow-[var(--admin-shadow)]", className)}>
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-heading text-sm font-semibold tracking-tight">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
