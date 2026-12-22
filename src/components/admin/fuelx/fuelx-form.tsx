"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveFuelxRecordAction } from "@/actions/admin/fuelx";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FUELX, LINES, type FuelxLine } from "@/lib/ecu/families";
import { parseYearLabel } from "@/lib/powertronic/years";
import { EMPTY_EVIDENCE, fuelxRecordSchema, type EvidenceInput, type FuelxRecordInput } from "@/validations/fuelx";
import { Field, Section } from "../form-bits";
import { EvidenceFields } from "./evidence-panel";


import { runConfirmed } from "../reauth";
const NEW = "__new";

function YearHint({ label, saved }: { label: string; saved: string }) {
  const t = label.trim();
  if (!t) return <p className="text-xs text-text-muted">e.g. 2017, 2017–2019, 2016–2021 &amp; 2023, or Not specified</p>;
  if (t === saved) return <p className="text-xs text-text-muted">As recorded</p>;
  let covers: string | null = null;
  try {
    const p = parseYearLabel(t);
    covers = p.specified ? `Covers ${p.years.join(", ")}` : "No years stated. Customers are asked to contact the team.";
  } catch {
    // shown as unreadable below
  }
  return <p className={covers ? "text-xs text-success" : "text-xs text-danger"}>{covers ?? "These years cannot be read. Use e.g. 2017, 2017–2019 or Not specified."}</p>;
}

/** Add or edit a FuelX record. The motorcycle of a verified record is read-only for staff (the server checks it too). */
export function FuelxForm({ id, initial, manufacturers, lockBike = false }: { id: string | null; initial: FuelxRecordInput; manufacturers: { id: string; name: string; isActive: boolean }[]; lockBike?: boolean }) {
  const router = useRouter();
  const [v, setV] = useState<FuelxRecordInput>(initial);
  const [maker, setMaker] = useState(initial.manufacturerId);
  const [withEvidence, setWithEvidence] = useState(!id);
  const [evidence, setEvidence] = useState<EvidenceInput>(EMPTY_EVIDENCE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<{ message: string; duplicateId?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<FuelxRecordInput>) => setV((s) => ({ ...s, ...patch }));

  async function submit() {
    const input: FuelxRecordInput = { ...v, manufacturerId: maker === NEW ? "" : maker, newManufacturer: maker === NEW ? v.newManufacturer : "", evidence: !id && withEvidence ? evidence : null };
    const parsed = fuelxRecordSchema.safeParse(input);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[i.path.join(".")] ??= i.message;
      setErrors(e);
      setFormError({ message: "Please fix the highlighted fields." });
      return;
    }
    setErrors({});
    setFormError(null);
    setSaving(true);
    try {
      const r = await runConfirmed(() => saveFuelxRecordAction(id, input));
      if (!r.ok) {
        setErrors(Object.fromEntries(Object.entries(r.fieldErrors ?? {}).flatMap(([k, m]) => (m?.[0] ? [[k, m[0]]] : []))));
        setFormError({ message: r.error, duplicateId: "duplicateId" in r ? r.duplicateId : undefined });
        toast.error(r.error);
        return;
      }
      for (const u of r.data.autoUnpublished) toast.warning(`Listing moved back to draft: ${u.reason}`);
      if (r.data.listingTextKept) toast.warning("Some listing text was written by hand and was not changed. Check it on the product.");
      if (!id) {
        toast.success("Record added. It is hidden until an admin verifies it.");
        router.push(`/admin/fuelx/${r.data.id}`);
        return;
      }
      toast.success(r.data.changes ? "Saved" : "No changes to save");
      set({ changeNote: "" });
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {formError && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {formError.message}{" "}
            {formError.duplicateId && (
              <Link href={`/admin/fuelx/${formError.duplicateId}`} className="font-medium underline">
                Open the existing record
              </Link>
            )}
          </span>
        </div>
      )}
      <Section title="Motorcycle" description="Exactly as the official source names it. Each FuelX product needs its own record and its own evidence.">
        {lockBike && <p className="text-xs text-text-muted">This record is officially verified, so only an admin can change the motorcycle, configuration or years.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="FuelX product" required error={errors.line} hint={id ? "Cannot be changed. Add a separate record for another product." : undefined}>
            <Select value={v.line} onValueChange={(x) => set({ line: x as FuelxLine })} disabled={!!id}>
              <SelectTrigger className="w-full" aria-label="FuelX product">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FUELX.lines.map((l) => (
                  <SelectItem key={l} value={l}>
                    {LINES[l].name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Manufacturer" required error={errors.manufacturerId}>
            <Select value={maker} onValueChange={setMaker} disabled={lockBike}>
              <SelectTrigger className="w-full" aria-label="Manufacturer" aria-invalid={!!errors.manufacturerId}>
                <SelectValue placeholder="Choose manufacturer" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NEW}>Add a new manufacturer…</SelectItem>
                {manufacturers.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                    {m.isActive ? "" : " (inactive)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {maker === NEW && (
            <Field label="New manufacturer" htmlFor="fx-maker" required error={errors.newManufacturer} hint="Created inactive: it is not shown in Shop by Bike until an admin activates it." className="sm:col-span-2">
              <Input id="fx-maker" maxLength={80} value={v.newManufacturer} onChange={(e) => set({ newManufacturer: e.target.value })} />
            </Field>
          )}
          <Field label="Model" htmlFor="fx-model" required error={errors.modelName}>
            <Input id="fx-model" maxLength={200} value={v.modelName} onChange={(e) => set({ modelName: e.target.value })} disabled={lockBike} aria-invalid={!!errors.modelName} placeholder="e.g. Bear 650" />
          </Field>
          <Field label="Variant / sensor configuration" htmlFor="fx-variant" error={errors.variant} hint="For example the number of O2 sensors, or the market the kit is for.">
            <Input id="fx-variant" maxLength={200} value={v.variant} onChange={(e) => set({ variant: e.target.value })} disabled={lockBike} placeholder="e.g. Three O2 Sensor" />
          </Field>
          <Field label="Years" htmlFor="fx-years" required error={errors.yearLabel}>
            <Input id="fx-years" maxLength={100} value={v.yearLabel} onChange={(e) => set({ yearLabel: e.target.value })} disabled={lockBike} aria-invalid={!!errors.yearLabel} placeholder="e.g. 2019–2024" />
            <YearHint label={v.yearLabel} saved={initial.yearLabel} />
          </Field>
        </div>
      </Section>

      {!id && (
        <Section title="Evidence" description="A new record starts as “Needs verification” and hidden. An admin verifies it when the evidence supports it.">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={withEvidence} onCheckedChange={(x) => setWithEvidence(x === true)} /> Add evidence now
          </label>
          {withEvidence && <EvidenceFields value={evidence} onChange={setEvidence} errors={{ kind: errors["evidence.kind"], url: errors["evidence.url"], quote: errors["evidence.quote"], title: errors["evidence.title"], yearsText: errors["evidence.yearsText"] }} />}
        </Section>
      )}

      <Section title="Notes">
        <Field label="Admin notes" htmlFor="fx-notes" error={errors.adminNotes} hint="Never shown to customers.">
          <Textarea id="fx-notes" rows={3} maxLength={2000} value={v.adminNotes} onChange={(e) => set({ adminNotes: e.target.value })} />
        </Field>
        {id && (
          <Field label="Reason for this change (optional)" htmlFor="fx-change" error={errors.changeNote} hint="Saved in the change history.">
            <Input id="fx-change" maxLength={300} value={v.changeNote} onChange={(e) => set({ changeNote: e.target.value })} />
          </Field>
        )}
        <Button type="submit" variant="brand" disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} {id ? "Save record" : "Add record"}
        </Button>
      </Section>
    </form>
  );
}
