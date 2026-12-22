"use client";

// Detail-page panels: ECU generation evidence (PowerTRONIC only), and the listing product of a PowerTRONIC or FuelX record
// (Onespot price + approval, publish / unpublish with the checkListingPublishable reasons).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, CheckCircle2, CircleSlash, ExternalLink, FilePlus2, Globe, GlobeLock, Loader2, Save, XCircle } from "lucide-react";
import { toast } from "sonner";
import { createFuelxListingAction, setFuelxApprovalAction, setFuelxPriceAction, setFuelxPublishedAction } from "@/actions/admin/fuelx";
import { saveGenerationAction, setListingApprovalAction, setListingPriceAction, setListingPublishedAction } from "@/actions/admin/powertronic";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, formatINR } from "@/lib/format";
import {
  ECU_GENERATION_LABEL,
  ECU_GENERATION_STATUSES,
  generationEvidenceIssues,
  isOfficialSourceUrl,
  needsOfficialGenerationProof,
  splitUrls,
  type EcuGenerationStatusValue,
} from "@/validations/powertronic";
import { Pill } from "../common";
import { Field } from "../form-bits";
import { ListingStatusPill, Panel } from "./ui";

import { ConfirmDialog } from "../confirm-dialog";
import { runConfirmed } from "../reauth";
type Autos = { autoUnpublished: { reason: string }[] };
function warnAuto(d: Autos) {
  for (const u of d.autoUnpublished) toast.warning(`Listing moved back to draft: ${u.reason}`);
}

// ─────────────────────────────── ECU generation

export type GenerationInitial = {
  generationStatus: EcuGenerationStatusValue;
  sourceUrls: string[];
  notes: string;
  officialProductUrl: string;
  checkedAt: string | null;
};

export function GenerationEditor({ fitmentId, initial }: { fitmentId: string; initial: GenerationInitial }) {
  const router = useRouter();
  const [status, setStatus] = useState<EcuGenerationStatusValue>(initial.generationStatus);
  const [urls, setUrls] = useState(initial.sourceUrls.join("\n"));
  const [notes, setNotes] = useState(initial.notes);
  const [productUrl, setProductUrl] = useState(initial.officialProductUrl);
  const [changeNote, setChangeNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const list = splitUrls(urls);
  const dirty = status !== initial.generationStatus || list.join("\n") !== initial.sourceUrls.join("\n") || notes.trim() !== initial.notes || productUrl.trim() !== initial.officialProductUrl;

  async function save() {
    const e: Record<string, string> = {};
    for (const i of generationEvidenceIssues({ status, sourceUrls: list, notes })) e[i.path] ??= i.message;
    if (productUrl.trim() && !isOfficialSourceUrl(productUrl)) e.officialProductUrl = "Must be an https page on powertronicecu.com or racedynamics.com";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const r = await runConfirmed(() => saveGenerationAction(fitmentId, { generationStatus: status, sourceUrls: list, notes: notes.trim(), officialProductUrl: productUrl.trim(), changeNote: changeNote.trim() }));
      if (!r.ok) {
        const fe: Record<string, string> = {};
        for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v?.[0]) fe[k] = v[0];
        setErrors(fe);
        toast.error(r.error);
        return;
      }
      toast.success(r.data.changes ? "ECU generation saved" : "No changes to save");
      warnAuto(r.data);
      setChangeNote("");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="ECU generation (V3 / V4)"
      description="Never inferred: V3 / V4 / multiple versions need at least one official https page on powertronicecu.com or racedynamics.com. Customers see “To be confirmed” unless V3 or V4 is verified."
      action={initial.checkedAt ? <span className="whitespace-nowrap text-xs text-text-muted">Checked {formatDateTime(initial.checkedAt)}</span> : undefined}
    >
      <div className="space-y-4 px-4 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Generation status" required>
            <Select value={status} onValueChange={(v) => setStatus(v as EcuGenerationStatusValue)}>
              <SelectTrigger className="w-full" aria-label="Generation status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ECU_GENERATION_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {ECU_GENERATION_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Official product page" htmlFor="g-product" error={errors.officialProductUrl} hint="Optional: the official shop page for this bike.">
            <Input id="g-product" type="url" value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="https://powertronicecu.com/…" />
          </Field>
        </div>
        <Field
          label="Source URLs (one per line)"
          htmlFor="g-urls"
          required={status !== "NEEDS_MANUFACTURER_CONFIRMATION"}
          error={errors.sourceUrls}
          hint={needsOfficialGenerationProof(status) ? "At least one official https page that proves the generation." : status === "NOT_FOUND_ON_OFFICIAL_SITE" ? "The official page(s) you checked." : undefined}
        >
          <Textarea id="g-urls" rows={3} className="font-mono text-xs" value={urls} onChange={(e) => setUrls(e.target.value)} placeholder="https://powertronicecu.com/…" />
          {list.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs">
              {list.map((u) => (
                <li key={u} className="flex items-center gap-1.5 break-all">
                  {isOfficialSourceUrl(u) ? <CheckCircle2 className="size-3.5 shrink-0 text-success" /> : <XCircle className="size-3.5 shrink-0 text-warning" />}
                  <a href={u} target="_blank" rel="noreferrer noopener" className="hover:text-brand">
                    {u}
                  </a>
                  {!isOfficialSourceUrl(u) && <span className="whitespace-nowrap text-warning">not an official site</span>}
                </li>
              ))}
            </ul>
          )}
        </Field>
        <Field label="Notes" htmlFor="g-notes" required error={errors.notes} hint="What was checked and why (e.g. which page lists the bike as V4).">
          <Textarea id="g-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Field label="Reason for this change (optional)" htmlFor="g-change">
              <Input id="g-change" maxLength={300} value={changeNote} onChange={(e) => setChangeNote(e.target.value)} />
            </Field>
          </div>
          <Button type="button" variant="brand" onClick={() => void save()} disabled={saving || !dirty}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} Save generation
          </Button>
        </div>
      </div>
    </Panel>
  );
}

// ─────────────────────────────── Listing product

export type ListingInfo = {
  id: string;
  sku: string | null;
  name: string;
  slug: string;
  status: string;
  price: number;
  priceApproved: boolean;
  isActive: boolean;
  publishedAt: string | null;
};

export type PriceLogEntry = { id: string; field: string; oldValue: number | null; newValue: number | null; at: string; by: string | null; note: string | null };

/** Each family has its own actions: the server refuses a FuelX action on a PowerTRONIC record and the other way round. */
const LISTING_ACTIONS = {
  powertronic: { price: setListingPriceAction, approve: setListingApprovalAction, publish: setListingPublishedAction },
  fuelx: { price: setFuelxPriceAction, approve: setFuelxApprovalAction, publish: setFuelxPublishedAction },
} as const;

function CreateDraftListing({ fitmentId }: { fitmentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const r = await runConfirmed(() => createFuelxListingAction(fitmentId));
      if (r.ok) toast.success(`Draft listing ${r.data.sku} created. It has no price and is not published.`);
      else toast.error(r.error);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => void run()} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <FilePlus2 />} Create draft listing
    </Button>
  );
}

const priceVal = (field: string, v: number | null) => (v === null ? "—" : field === "priceApproved" ? (v ? "Approved" : "Not approved") : v > 0 ? formatINR(v) : "Not set");

export function ListingPanel({
  family = "powertronic",
  fitmentId,
  isAdmin,
  listing,
  publish,
  priceLog,
}: {
  family?: keyof typeof LISTING_ACTIONS;
  fitmentId: string;
  isAdmin: boolean;
  listing: ListingInfo | null;
  publish: { ok: boolean; reasons: string[] };
  priceLog: PriceLogEntry[];
}) {
  const router = useRouter();
  const actions = LISTING_ACTIONS[family];
  // FuelX publishing is the admin's decision; PowerTRONIC staff keep the rights they already had
  const canPublish = isAdmin || family === "powertronic";
  const [price, setPrice] = useState(listing && listing.price > 0 ? String(listing.price) : "");
  const [approve, setApprove] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<null | "price" | "approve" | "publish">(null);
  const [err, setErr] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string[] | null>(null);
  const [ask, setAsk] = useState<{ title: string; description: string; label: string; danger?: boolean; go: () => void } | null>(null);
  const brand = family === "fuelx" ? "FuelX" : "PowerTRONIC";

  if (!listing && family === "fuelx") {
    return (
      <Panel title="Listing product" description="The motorcycle-specific product that carries the Onespot price, its approval and the publish state.">
        <div className="space-y-3 px-4 py-3 text-sm">
          <p className="text-text-muted">No listing yet. A draft has no price and no photo, and customers cannot see it.</p>
          <CreateDraftListing fitmentId={fitmentId} />
        </div>
      </Panel>
    );
  }
  if (!listing) {
    return (
      <Panel title="Listing product" description="The motorcycle-specific product that carries the Onespot price, its approval and the publish state.">
        <p className="px-4 py-3 text-sm text-text-muted">
          No listing product yet.{" "}
          {isAdmin ? (
            <>
              Run{" "}
              <Link href="/admin/powertronic/import" className="text-brand hover:underline">
                Sync product listings
              </Link>{" "}
              to create it.
            </>
          ) : (
            "An admin can create it with “Sync product listings”."
          )}
        </p>
      </Panel>
    );
  }

  async function act(kind: "price" | "approve" | "publish", fn: () => Promise<{ ok: true; data: Autos | { changed: boolean } } | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined>; reasons?: string[] }>, ok: string) {
    setBusy(kind);
    setErr(null);
    setBlocked(null);
    try {
      const r = await runConfirmed(() => fn());
      if (!r.ok) {
        const fe = r.fieldErrors ? Object.values(r.fieldErrors).flat().filter(Boolean)[0] : undefined;
        if (r.reasons?.length) setBlocked(r.reasons);
        else setErr(fe ?? r.error);
        toast.error(fe ?? r.error);
        return;
      }
      toast.success(ok);
      if ("autoUnpublished" in r.data) warnAuto(r.data);
      setNote("");
      setApprove(false);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  function savePrice() {
    const v = price.trim();
    const num = v === "" ? null : Number(v);
    if (num !== null && (!Number.isInteger(num) || num < 1)) return setErr("Enter a whole number of rupees (at least ₹1), or leave empty to clear the price.");
    const go = () => void act("price", () => actions.price(fitmentId, { price: num, approve: num !== null && approve, note: note.trim() }), num === null ? "Onespot price cleared" : "Onespot price saved");
    if (num !== null && approve)
      setAsk({ title: `Set and approve ${formatINR(num)}?`, description: `The ${brand} listing gets the Onespot price ${formatINR(num)}, approved at once. If it is published, customers pay this price straight away.`, label: "Save and approve", go });
    else go();
  }
  function confirmThen(title: string, description: string, label: string, go: () => void, danger?: boolean) {
    setAsk({ title, description, label, danger, go });
  }

  const published = listing.status === "PUBLISHED";

  return (
    <Panel
      title="Listing product"
      description="The Onespot price, its approval and the publish state live on this product (not on the fitment record)."
      action={<ListingStatusPill status={listing.status} />}
    >
      <div className="space-y-4 px-4 py-4 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium">{listing.name}</p>
            <p className="font-mono text-xs text-text-muted">{listing.sku ?? "No SKU"}</p>
            {listing.publishedAt && <p className="text-xs text-text-muted">Published {formatDateTime(listing.publishedAt)}</p>}
            {!listing.isActive && <Pill className="mt-1">Product inactive</Pill>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/products/${listing.id}`}>Edit listing product</Link>
            </Button>
            {published && (
              <Button asChild variant="ghost" size="sm">
                <a href={`/products/${listing.slug}`} target="_blank" rel="noreferrer noopener">
                  View on store <ExternalLink />
                </a>
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">Onespot price</p>
            <p>
              <span className="font-heading text-lg font-bold">{listing.price > 0 ? formatINR(listing.price) : "Not set"}</span>{" "}
              {listing.price > 0 && (listing.priceApproved ? <Pill tone="green">Approved</Pill> : <Pill tone="amber">Awaiting approval</Pill>)}
            </p>
          </div>
          {isAdmin ? (
            <>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <Field label="New Onespot price (₹, whole rupees)" htmlFor="l-price" hint="Leave empty to clear. A changed price loses its approval unless you approve it now.">
                  <Input id="l-price" type="number" inputMode="numeric" min={1} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
                </Field>
                <label className="flex items-center gap-2 self-center text-sm">
                  <Checkbox checked={approve} onCheckedChange={(v) => setApprove(v === true)} disabled={price.trim() === ""} /> Approve now
                </label>
              </div>
              <Field label="Note (optional)" htmlFor="l-note" hint="Saved in the price history and the record history.">
                <Input id="l-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="brand" size="sm" onClick={savePrice} disabled={!!busy}>
                  {busy === "price" ? <Loader2 className="animate-spin" /> : <Save />} Save price
                </Button>
                {listing.priceApproved ? (
                  <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => void act("approve", () => actions.approve(fitmentId, { approved: false, note: note.trim() }), "Price approval removed")}>
                    {busy === "approve" ? <Loader2 className="animate-spin" /> : <CircleSlash />} Unapprove price
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!!busy || !(listing.price > 0)}
                    onClick={() =>
                      confirmThen(
                        `Approve ${formatINR(listing.price)}?`,
                        `Customers pay ${formatINR(listing.price)} for this ${brand} listing once it is published.`,
                        "Approve price",
                        () => void act("approve", () => actions.approve(fitmentId, { approved: true, note: note.trim() }), "Price approved"),
                      )
                    }
                  >
                    {busy === "approve" ? <Loader2 className="animate-spin" /> : <BadgeCheck />} Approve {listing.price > 0 ? formatINR(listing.price) : "price"}
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-text-muted">Only an admin can change the Onespot price or its approval.</p>
          )}
          {priceLog.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-text-muted">Price history ({priceLog.length})</summary>
              <ul className="mt-1 space-y-0.5">
                {priceLog.map((p) => (
                  <li key={p.id} className="text-text-muted">
                    {formatDateTime(p.at)} · {p.field === "priceApproved" ? "Approval" : p.field === "price" ? "Price" : p.field}: {priceVal(p.field, p.oldValue)} → {priceVal(p.field, p.newValue)}
                    {p.by ? ` · ${p.by}` : ""}
                    {p.note ? ` · ${p.note}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <div className="space-y-2 rounded-lg border border-line p-3">
          <p className="font-medium">Publishing</p>
          {publish.ok ? (
            <p className="flex items-center gap-1.5 text-success">
              <CheckCircle2 className="size-4" /> Passes the publish rules.
            </p>
          ) : (
            <>
              <p className="text-warning">{published ? "Published, but it no longer passes the publish rules:" : "Cannot be published yet:"}</p>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-text-muted">
                {publish.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </>
          )}
          {blocked && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-danger" aria-label="Publish blocked because">
              {blocked.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {!canPublish && <p className="text-xs text-text-muted">Only an admin can publish or unpublish this listing.</p>}
          {canPublish && (
            <div className="flex flex-wrap gap-2">
              {published ? (
                <Button type="button" variant="destructive" size="sm" disabled={!!busy} onClick={() =>
                    confirmThen(
                      "Unpublish this listing?",
                      `“${listing.name}” disappears from the store and customers can no longer order it.`,
                      "Unpublish",
                      () => void act("publish", () => actions.publish(fitmentId, { publish: false, note: "" }), "Listing unpublished"),
                      true,
                    )
                  }>
                  {busy === "publish" ? <Loader2 className="animate-spin" /> : <GlobeLock />} Unpublish
                </Button>
              ) : (
                <Button type="button" variant="brand" size="sm" disabled={!!busy || !publish.ok} onClick={() =>
                    confirmThen(
                      "Publish this listing?",
                      `“${listing.name}” becomes visible on the store at ${listing.price > 0 ? formatINR(listing.price) : "its approved price"} and customers can order it.`,
                      "Publish",
                      () => void act("publish", () => actions.publish(fitmentId, { publish: true, note: "" }), "Listing published"),
                    )
                  }>
                  {busy === "publish" ? <Loader2 className="animate-spin" /> : <Globe />} Publish
                </Button>
              )}
            </div>
          )}
        </div>
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={!!ask}
        onOpenChange={(o) => !o && setAsk(null)}
        title={ask?.title ?? ""}
        description={ask?.description ?? ""}
        confirmLabel={ask?.label ?? "Confirm"}
        danger={ask?.danger}
        onConfirm={() => {
          const go = ask?.go;
          setAsk(null);
          go?.();
        }}
      />
    </Panel>
  );
}
