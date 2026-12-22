"use client";

// Evidence list of one PowerTRONIC or FuelX record, with "Add evidence". Used on both detail pages.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import { addEvidenceAction } from "@/actions/admin/fuelx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EVIDENCE_KINDS, EVIDENCE_LABEL, isOfficialPage, type EvidenceKind } from "@/lib/ecu/evidence";
import type { ProductLine } from "@/lib/ecu/families";
import { formatDate } from "@/lib/format";
import { EMPTY_EVIDENCE, evidenceIssues, type EcuGroup, type EvidenceInput } from "@/validations/fuelx";
import { Pill } from "../common";
import { Field } from "../form-bits";
import { FormDialog } from "../form-dialog";
import { Panel } from "../powertronic/ui";
import { EvidencePill } from "./ui";
import { runConfirmed } from "../reauth";

export type EvidenceRow = { id: string; kind: string; url: string | null; title: string | null; quote: string | null; generation: string | null; yearsText: string | null; checkedAt: string; checkedBy: string | null };
type Errors = Partial<Record<"kind" | "url" | "quote" | "title" | "yearsText", string>>;

const QUOTE_LABEL: Partial<Record<EvidenceKind, string>> = { MANUFACTURER_CONFIRMATION: "Who confirmed it, when and how" };
const NEEDS_PAGE: readonly string[] = ["PRODUCT_PAGE", "INSTALLATION_MANUAL", "CALIBRATION_MAP"];

/** The evidence inputs, shared by the dialog below and the "Add FuelX record" form. */
export function EvidenceFields({ value, onChange, errors, withGeneration = false }: { value: EvidenceInput; onChange: (v: EvidenceInput) => void; errors: Errors; withGeneration?: boolean }) {
  const set = (patch: Partial<EvidenceInput>) => onChange({ ...value, ...patch });
  const needsPage = NEEDS_PAGE.includes(value.kind);
  return (
    <div className="space-y-4">
      <Field label="Kind of evidence" required error={errors.kind}>
        <Select value={value.kind} onValueChange={(v) => set({ kind: v as EvidenceKind })}>
          <SelectTrigger className="w-full" aria-label="Kind of evidence">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EVIDENCE_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {EVIDENCE_LABEL[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {value.kind === "CALIBRATION_MAP" && <p className="text-xs text-warning">A calibration map shows that a tune file exists. It does not prove that the kit fits the motorcycle.</p>}
      <Field label={needsPage ? "Official address" : "Address (optional)"} htmlFor="ev-url" required={needsPage} error={errors.url} hint={needsPage ? "The exact page or file on powertronicecu.com or racedynamics.com, not the homepage." : undefined}>
        <Input id="ev-url" type="url" maxLength={500} value={value.url} onChange={(e) => set({ url: e.target.value })} aria-invalid={!!errors.url} placeholder="https://powertronicecu.com/product/…" />
      </Field>
      <Field label={QUOTE_LABEL[value.kind] ?? "Text that names the motorcycle"} htmlFor="ev-quote" required={needsPage || value.kind === "MANUFACTURER_CONFIRMATION"} error={errors.quote} hint="Copied exactly, including the variant or sensor configuration.">
        <Textarea id="ev-quote" rows={2} maxLength={1000} value={value.quote} onChange={(e) => set({ quote: e.target.value })} aria-invalid={!!errors.quote} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Page or document title" htmlFor="ev-title" error={errors.title}>
          <Input id="ev-title" maxLength={300} value={value.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="Years as stated there" htmlFor="ev-years" error={errors.yearsText}>
          <Input id="ev-years" maxLength={100} value={value.yearsText} onChange={(e) => set({ yearsText: e.target.value })} placeholder="e.g. 2019–2024" />
        </Field>
        {withGeneration && (
          <Field label="ECU generation named there" hint="Only when the page itself says V3 or V4.">
            <Select value={value.generation ?? "none"} onValueChange={(v) => set({ generation: v === "none" ? null : (v as "V3" | "V4") })}>
              <SelectTrigger className="w-full" aria-label="ECU generation named there">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not stated</SelectItem>
                <SelectItem value="V3">V3</SelectItem>
                <SelectItem value="V4">V4</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        )}
      </div>
    </div>
  );
}

const trimmed = (e: EvidenceInput) => ({ ...e, url: e.url.trim(), title: e.title.trim(), quote: e.quote.trim() });
export function evidenceErrors(e: EvidenceInput, line: ProductLine): Errors {
  const out: Errors = {};
  for (const i of evidenceIssues(trimmed(e), line)) out[i.path] ??= i.message;
  return out;
}

export function EvidencePanel({ group, line, fitmentId, evidence, proven }: { group: EcuGroup; line: ProductLine; fitmentId: string; evidence: EvidenceRow[]; proven: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<EvidenceInput>(EMPTY_EVIDENCE);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const found = evidenceErrors(draft, line);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const r = await runConfirmed(() => addEvidenceAction(group, fitmentId, draft));
      if (!r.ok) {
        setErrors(Object.fromEntries(Object.entries(r.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(r.error);
        return;
      }
      toast.success("Evidence added");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title={`Evidence (${evidence.length})`}
      description="Official pages, manuals and confirmations that name this motorcycle. Adding evidence does not change the status."
      action={
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setDraft(EMPTY_EVIDENCE);
            setErrors({});
            setOpen(true);
          }}
        >
          <Plus /> Add evidence
        </Button>
      }
    >
      <p className={`px-4 pt-3 text-sm ${proven ? "text-success" : "text-warning"}`}>
        {proven ? "The evidence supports “Officially verified”." : "Nothing here proves compatibility yet. An official product page, an official manual or the manufacturer's confirmation is needed."}
      </p>
      {evidence.length === 0 ? (
        <p className="px-4 py-3 text-sm text-text-muted">No evidence recorded.</p>
      ) : (
        <ul className="divide-y divide-border">
          {evidence.map((e) => (
            <li key={e.id} className="space-y-1 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <EvidencePill kind={e.kind} />
                {e.generation && <Pill tone="blue">{e.generation}</Pill>}
                {e.yearsText && <span className="text-xs text-text-muted">Years stated: {e.yearsText}</span>}
              </div>
              {e.title && <p className="break-words font-medium">{e.title}</p>}
              {e.quote && e.quote !== e.title && <p className="break-words text-text-muted">“{e.quote}”</p>}
              {e.url && (
                <a href={e.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 break-all text-xs text-brand hover:underline">
                  {e.url} <ExternalLink className="size-3 shrink-0" />
                </a>
              )}
              {e.url && !isOfficialPage(e.url) && <p className="text-xs text-warning">Not a page on an official site</p>}
              <p className="text-xs text-text-muted">
                Checked {formatDate(e.checkedAt)}
                {e.checkedBy ? ` by ${e.checkedBy}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
      <FormDialog
        open={open}
        onOpenChange={(o) => !saving && setOpen(o)}
        title="Add evidence"
        description="Record what an official source says about this motorcycle. The entry is added to the change history."
        submitting={saving}
        submitLabel="Add evidence"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <EvidenceFields value={draft} onChange={setDraft} errors={errors} withGeneration={group === "powertronic"} />
      </FormDialog>
    </Panel>
  );
}
