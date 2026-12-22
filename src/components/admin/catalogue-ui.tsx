import { Pill } from "./common";

export const STAGED_STATUS_LABEL: Record<string, string> = {
  DISCOVERED: "Discovered",
  EXTRACTED: "Extracted",
  NEEDS_REVIEW: "Needs review",
  IMAGE_PERMISSION_PENDING: "Image permission pending",
  READY_TO_IMPORT: "Ready to import",
  IMPORTED: "Imported",
  PUBLISHED: "Published",
  FAILED: "Failed",
  ARCHIVED: "Archived",
};

const STAGED_TONE: Record<string, "gray" | "blue" | "amber" | "orange" | "green" | "violet" | "red"> = {
  DISCOVERED: "gray",
  EXTRACTED: "blue",
  NEEDS_REVIEW: "amber",
  IMAGE_PERMISSION_PENDING: "orange",
  READY_TO_IMPORT: "violet",
  IMPORTED: "blue",
  PUBLISHED: "green",
  FAILED: "red",
  ARCHIVED: "gray",
};

export function StagedStatusPill({ status }: { status: string }) {
  return <Pill tone={STAGED_TONE[status] ?? "gray"}>{STAGED_STATUS_LABEL[status] ?? status}</Pill>;
}

export const PRODUCT_STATUS_LABEL: Record<string, string> = { DRAFT: "Draft", NEEDS_REVIEW: "Needs review", PUBLISHED: "Published", ARCHIVED: "Archived" };
const PRODUCT_TONE: Record<string, "gray" | "amber" | "green"> = { DRAFT: "gray", NEEDS_REVIEW: "amber", PUBLISHED: "green", ARCHIVED: "gray" };

export function ProductStatusPill({ status }: { status: string }) {
  return <Pill tone={PRODUCT_TONE[status] ?? "gray"}>{PRODUCT_STATUS_LABEL[status] ?? status}</Pill>;
}

export const FLAG_LABEL: Record<string, string> = {
  missing_description: "No description",
  price_missing: "No source price",
  no_images: "No images",
  description_has_claims: "Description has claims",
  category_guess: "Category guessed",
  fitment_unclear: "Fitment unclear",
  possible_duplicate: "Possible duplicate",
  duplicate_resolved: "Duplicate resolved",
  link_checked: "Compared with Onespot",
  linked_existing_listing: "Linked to existing listing",
  covered_by_fitments: "Already covered",
};
const GREEN_FLAGS = ["duplicate_resolved", "link_checked", "linked_existing_listing", "covered_by_fitments"];
export const flagLabel = (f: string) => FLAG_LABEL[f] ?? f.replace(/_/g, " ");

export function FlagPills({ flags }: { flags: string[] }) {
  if (!flags.length) return <span className="text-xs text-text-muted">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <Pill key={f} tone={f === "possible_duplicate" ? "orange" : GREEN_FLAGS.includes(f) ? "green" : "amber"} className="text-[11px]">
          {flagLabel(f)}
        </Pill>
      ))}
    </div>
  );
}

/** Keeps the action column of a wide table in view while the rest scrolls. Use on its head and its cells. */
export const STICKY_ACTIONS = "sticky right-0 z-10 bg-card text-right shadow-[-8px_0_8px_-8px_rgb(0_0_0/0.15)]";

export function priceRange(min: number | null, max: number | null): string {
  const f = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  if (min == null && max == null) return "—";
  if (min != null && max != null && min !== max) return `${f(min)} – ${f(max)}`;
  return f((min ?? max) as number);
}

export const IMAGE_PERMISSION_LABEL: Record<string, string> = {
  SOURCE_REFERENCE: "Source reference",
  AWAITING_PERMISSION: "Awaiting permission",
  AUTHORIZED: "Authorized – not uploaded",
  UPLOADED: "Uploaded",
  MISSING: "Missing",
};
const IMAGE_TONE: Record<string, "gray" | "amber" | "blue" | "green" | "red"> = { SOURCE_REFERENCE: "gray", AWAITING_PERMISSION: "amber", AUTHORIZED: "blue", UPLOADED: "green", MISSING: "red" };
/** `labels` overrides the wording for a single screen (e.g. "Image permission pending" on PowerTRONIC images). */
export function ImagePermissionPill({ permission, labels }: { permission: string; labels?: Partial<Record<string, string>> }) {
  return <Pill tone={IMAGE_TONE[permission] ?? "gray"}>{labels?.[permission] ?? IMAGE_PERMISSION_LABEL[permission] ?? permission}</Pill>;
}
