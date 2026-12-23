"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Clock, ImagePlus, Loader2, PackageSearch, Video } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import type { ActionResult } from "@/types";
import { evidencePassAction, lookupOrderAction, refreshOrderAction, submitComplaintAction, type SupportLookup } from "@/actions/order-support";
import { Field, describedBy, inputClass, textareaClass } from "@/components/contact/field";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DAMAGE_REPORT_HOURS } from "@/content/policies";
import { COMPLAINT_STATUS_LABELS, COMPLAINT_TYPES, SUPPORT_PASS_EXPIRED, COMPLAINT_TYPE_LABELS, MAX_PHOTOS, MAX_VIDEOS } from "@/lib/complaints/rules";
import { formatDate, formatDateTime, imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import { complaintSchema, orderLookupSchema } from "@/validations/complaints";
import { FinalUploadError, uploadPhoto, uploadVideo } from "./upload";

type LookupIn = z.input<typeof orderLookupSchema>;
type LookupOut = z.output<typeof orderLookupSchema>;
type ReportIn = z.input<typeof complaintSchema>;
type ReportOut = z.output<typeof complaintSchema>;

const ORDER_STATUS: Record<string, string> = {
  PENDING: "Received, waiting for confirmation",
  CONFIRMED: "Confirmed",
  PROCESSING: "Being prepared",
  SHIPPED: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

type UploadRow = { name: string; state: "waiting" | "uploading" | "done" | "failed"; error?: string; pct?: number };

const legend = "mb-4 font-heading text-lg font-bold uppercase tracking-tight";
const box = "rounded-md border border-line bg-surface p-5 sm:p-6";

export function OrderSupport({ initialOrderNumber, whatsappNumber }: { initialOrderNumber: string; whatsappNumber: string | null }) {
  const [order, setOrder] = useState<SupportLookup | null>(null);
  const [mode, setMode] = useState<"view" | "report" | "evidence" | "done">("view");
  const [target, setTarget] = useState<{ reference: string; uploadPass: string } | null>(null);
  // the details the customer looked the order up with, kept in memory only, to renew an expired pass without losing the form
  const creds = useRef<LookupOut | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [order?.orderNumber, mode]);

  if (!order)
    return (
      <LookupForm
        initialOrderNumber={initialOrderNumber}
        onFound={(o, values) => {
          creds.current = values;
          setOrder(o);
        }}
      />
    );

  /** Runs a call with the order pass; if the pass has expired, looks the order up again and retries once. */
  async function withPass<T>(call: (pass: string) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
    const first = await call(order!.pass);
    if (first.ok || first.error !== SUPPORT_PASS_EXPIRED || !creds.current) return first;
    const again = await lookupOrderAction(creds.current);
    if (!again.ok) return first;
    setOrder(again.data);
    return call(again.data.pass);
  }

  const refresh = async () => {
    const r = await withPass((pass) => refreshOrderAction(pass));
    if (r.ok) setOrder(r.data);
  };

  return (
    <div className="min-w-0 space-y-8">
      <OrderPanel order={order} headingRef={mode === "view" ? heading : undefined} />

      {mode === "view" && (
        <>
          <Reports
            order={order}
            onAddEvidence={async (id, reference) => {
              const r = await withPass((pass) => evidencePassAction(pass, id));
              if (r.ok) {
                setTarget({ reference, uploadPass: r.data.uploadPass });
                setMode("evidence");
              } else toast.error(r.error);
            }}
          />
          {order.canReport ? (
            <Button variant="brand" size="xl" onClick={() => setMode("report")}>
              Report a problem with this order
            </Button>
          ) : (
            <p className={cn(box, "text-sm text-text-muted")}>
              {order.status === "CANCELLED"
                ? "This order was cancelled. If something is wrong, please contact us."
                : "This order already has several open reports. We will contact you about them; you can still add photos to an open report."}
            </p>
          )}
        </>
      )}

      {mode === "report" && (
        <ReportForm
          order={order}
          submit={(values) => withPass((pass) => submitComplaintAction(pass, values))}
          headingRef={heading}
          onCancel={() => setMode("view")}
          onCreated={(reference, uploadPass, files) => {
            setTarget({ reference, uploadPass });
            setMode(files ? "evidence" : "done");
            void refresh();
          }}
        />
      )}

      {mode === "evidence" && target && (
        <EvidenceUpload
          reference={target.reference}
          uploadPass={target.uploadPass}
          uploads={order.uploads}
          headingRef={heading}
          whatsappNumber={whatsappNumber}
          onFinished={() => {
            setMode("done");
            void refresh();
          }}
        />
      )}

      {mode === "done" && target && (
        <div className={cn(box, "text-center")} role="status">
          <CheckCircle2 className="mx-auto size-10 text-brand" strokeWidth={1.25} aria-hidden="true" />
          <h2 ref={heading} tabIndex={-1} className="display mt-4 text-3xl outline-none">
            Report received
          </h2>
          <p className="mt-3 text-text-muted">
            Your reference is <span className="font-heading font-bold text-white">{target.reference}</span>. We will check it and contact you on the phone number
            you gave. Please keep the item and its packaging until then.
          </p>
          <Button variant="outline-light" size="lg" className="mt-6" onClick={() => setMode("view")}>
            Back to the order
          </Button>
        </div>
      )}
    </div>
  );
}

function LookupForm({ initialOrderNumber, onFound }: { initialOrderNumber: string; onFound: (o: SupportLookup, values: LookupOut) => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm<LookupIn, unknown, LookupOut>({ resolver: zodResolver(orderLookupSchema), defaultValues: { orderNumber: initialOrderNumber, contact: "", website: "" } });
  const err = (k: keyof LookupIn) => errors[k]?.message as string | undefined;

  return (
    <form
      method="post"
      noValidate
      aria-busy={pending}
      className={cn(box, "space-y-5")}
      onSubmit={handleSubmit((v) =>
        start(async () => {
          setError(null);
          const r = await lookupOrderAction(v);
          if (r.ok) return onFound(r.data, v);
          setError(r.error);
          for (const [k, msg] of Object.entries(r.fieldErrors ?? {})) if (msg?.[0]) setFieldError(k as keyof LookupIn, { message: msg[0] });
        }),
      )}
    >
      <div className="flex items-center gap-3">
        <PackageSearch className="size-6 text-brand" aria-hidden="true" />
        <h2 className="font-heading text-xl font-bold uppercase tracking-tight">Find your order</h2>
      </div>
      <p className="text-sm text-text-muted">Enter your order number and the email or phone number you used at checkout.</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="os-orderNumber" label="Order number" required error={err("orderNumber")} hint="For example OSA-2026-000123">
          <Input id="os-orderNumber" autoComplete="off" className={inputClass} aria-invalid={!!errors.orderNumber} aria-describedby={describedBy("os-orderNumber", err("orderNumber"), "x")} {...register("orderNumber")} />
        </Field>
        <Field id="os-contact" label="Email or phone" required error={err("contact")}>
          <Input id="os-contact" autoComplete="off" className={inputClass} aria-invalid={!!errors.contact} aria-describedby={describedBy("os-contact", err("contact"))} {...register("contact")} />
        </Field>
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label htmlFor="os-website">Website</label>
        <input id="os-website" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>
      <div aria-live="polite">
        {error && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" data-icon="inline-start" />}
        Find order
      </Button>
    </form>
  );
}

function OrderPanel({ order, headingRef }: { order: SupportLookup; headingRef?: React.RefObject<HTMLHeadingElement | null> }) {
  const late = order.hoursSinceDelivery !== null && order.hoursSinceDelivery > DAMAGE_REPORT_HOURS;
  return (
    <section aria-labelledby="os-order" className={box}>
      <h2 id="os-order" ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold uppercase tracking-tight outline-none">
        Order {order.orderNumber}
      </h2>
      {order.isDemo && <p className="mt-2 text-xs text-warning">Demo order: reports are saved for demonstration only.</p>}
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-text-muted">Placed</dt>
          <dd>{formatDate(order.placedAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-muted">Status</dt>
          <dd>{ORDER_STATUS[order.status] ?? order.status}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-muted">Delivered</dt>
          <dd>{order.deliveredAt ? formatDateTime(order.deliveredAt) : "Not recorded yet"}</dd>
        </div>
      </dl>
      <p className={cn("mt-4 flex items-start gap-2 rounded-md border p-3 text-sm", late ? "border-warning/50 bg-warning/10" : "border-line")}>
        <Clock className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
        <span>
          {order.hoursSinceDelivery === null
            ? `Please report a damaged, defective or wrong item within ${DAMAGE_REPORT_HOURS} hours of delivery.`
            : late
              ? `It has been more than ${DAMAGE_REPORT_HOURS} hours since delivery. You can still report the problem: we review every report.`
              : `Delivered ${order.hoursSinceDelivery} hours ago. Please report any problem within ${DAMAGE_REPORT_HOURS} hours of delivery.`}
        </span>
      </p>
      <ul className="mt-5 divide-y divide-line border-t border-line">
        {order.items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-sm border border-line bg-ink">
              {i.imageUrl && <Image src={imageUrl(i.imageUrl, 120)} alt="" fill sizes="48px" className="object-cover" />}
            </div>
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium">{i.name}</p>
              <p className="text-xs text-text-muted">
                {i.variantTitle ? `${i.variantTitle} · ` : ""}SKU {i.sku} · Qty {i.quantity}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Reports({ order, onAddEvidence }: { order: SupportLookup; onAddEvidence: (id: string, reference: string) => void }) {
  if (!order.complaints.length) return null;
  return (
    <section aria-labelledby="os-reports" className={box}>
      <h2 id="os-reports" className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">
        Your reports for this order
      </h2>
      <ul className="mt-4 space-y-3">
        {order.complaints.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line p-4 text-sm">
            <div>
              <p className="font-heading font-bold">{c.reference}</p>
              <p className="text-text-muted">
                {c.type} · {formatDate(c.createdAt)} · {c.evidence} {c.evidence === 1 ? "file" : "files"}
              </p>
              <p className="mt-1">
                Status: <span className="text-white">{c.status}</span>
                {c.resolution ? ` · ${c.resolution}` : ""}
              </p>
              {c.status === COMPLAINT_STATUS_LABELS.REJECTED && (
                <p className="mt-1 text-xs text-text-muted">
                  If you disagree, please contact us so we can look again. You can also call the National Consumer Helpline (1915) or file a complaint at
                  e-daakhil.nic.in.
                </p>
              )}
            </div>
            {c.open && (order.uploads.photos || order.uploads.videos) && (
              <Button variant="outline-light" size="sm" onClick={() => onAddEvidence(c.id, c.reference)}>
                Add photos or video
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReportForm({
  order,
  submit,
  headingRef,
  onCancel,
  onCreated,
}: {
  order: SupportLookup;
  submit: (values: ReportOut) => Promise<ActionResult<{ reference: string; complaintId: string; uploadPass: string }>>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onCancel: () => void;
  onCreated: (reference: string, uploadPass: string, files: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [wantsFiles, setWantsFiles] = useState(true);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm<ReportIn, unknown, ReportOut>({
    resolver: zodResolver(complaintSchema),
    defaultValues: { type: undefined, itemIds: order.items.length === 1 ? [order.items[0].id] : [], description: "", contactName: "", contactPhone: "", contactEmail: "", website: "" },
  });
  const err = (k: keyof ReportIn) => errors[k]?.message as string | undefined;

  return (
    <form
      method="post"
      noValidate
      aria-busy={pending}
      className={cn(box, "space-y-8")}
      onSubmit={handleSubmit((v) =>
        start(async () => {
          setError(null);
          const r = await submit(v);
          if (r.ok) return onCreated(r.data.reference, r.data.uploadPass, wantsFiles && (order.uploads.photos || order.uploads.videos));
          setError(r.error);
          for (const [k, msg] of Object.entries(r.fieldErrors ?? {})) if (msg?.[0]) setFieldError(k as keyof ReportIn, { message: msg[0] });
        }),
      )}
    >
      <h2 ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold uppercase tracking-tight outline-none">
        Report a problem
      </h2>

      <fieldset aria-describedby={err("type") ? "os-type-error" : undefined}>
        <legend className={legend}>What went wrong?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {COMPLAINT_TYPES.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-3 rounded-md border border-line p-3 text-sm has-[:checked]:border-brand">
              <input type="radio" value={t} className="size-4 accent-brand" {...register("type")} />
              {COMPLAINT_TYPE_LABELS[t]}
            </label>
          ))}
        </div>
        {err("type") && (
          <p id="os-type-error" role="alert" className="mt-2 text-xs text-danger">
            {err("type")}
          </p>
        )}
      </fieldset>

      {order.items.length > 1 && (
        <fieldset>
          <legend className={legend}>Which items? (optional)</legend>
          <div className="space-y-2">
            {order.items.map((i) => (
              <label key={i.id} className="flex cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" value={i.id} className="size-4 accent-brand" {...register("itemIds")} />
                {i.name}
                {i.variantTitle ? ` (${i.variantTitle})` : ""} × {i.quantity}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <Field id="os-description" label="Describe the problem" required error={err("description")} hint="What is wrong, and when did you notice it?">
        <Textarea id="os-description" rows={5} className={textareaClass} aria-invalid={!!errors.description} aria-describedby={describedBy("os-description", err("description"), "x")} {...register("description")} />
      </Field>

      <fieldset className="space-y-5">
        <legend className={legend}>How can we reach you?</legend>
        <Field id="os-contactName" label="Name" required error={err("contactName")}>
          <Input id="os-contactName" autoComplete="name" className={inputClass} aria-invalid={!!errors.contactName} aria-describedby={describedBy("os-contactName", err("contactName"))} {...register("contactName")} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="os-contactPhone" label="Phone" required error={err("contactPhone")}>
            <Input id="os-contactPhone" type="tel" inputMode="tel" autoComplete="tel" className={inputClass} aria-invalid={!!errors.contactPhone} aria-describedby={describedBy("os-contactPhone", err("contactPhone"))} {...register("contactPhone")} />
          </Field>
          <Field id="os-contactEmail" label="Email (optional)" error={err("contactEmail")}>
            <Input id="os-contactEmail" type="email" autoComplete="email" className={inputClass} aria-invalid={!!errors.contactEmail} aria-describedby={describedBy("os-contactEmail", err("contactEmail"))} {...register("contactEmail")} />
          </Field>
        </div>
      </fieldset>

      {(order.uploads.photos || order.uploads.videos) && (
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={wantsFiles} onChange={(e) => setWantsFiles(e.target.checked)} className="mt-1 size-4 accent-brand" />
          <span>
            Next, I will add photos{order.uploads.videos ? " and an optional unboxing video" : ""}.
            <span className="mt-0.5 block text-xs text-text-muted">Photos of the product, the packaging and the shipping label help us decide quickly.</span>
          </span>
        </label>
      )}

      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label htmlFor="os-website2">Website</label>
        <input id="os-website2" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div aria-live="polite">
        {error && (
          <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="brand" size="lg" disabled={pending}>
          {pending && <Loader2 className="animate-spin" data-icon="inline-start" />}
          Send report
        </Button>
        <Button type="button" variant="outline-light" size="lg" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function EvidenceUpload({
  reference,
  uploadPass,
  uploads,
  headingRef,
  whatsappNumber,
  onFinished,
}: {
  reference: string;
  uploadPass: string;
  uploads: SupportLookup["uploads"];
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  whatsappNumber: string | null;
  onFinished: () => void;
}) {
  const [photos, setPhotos] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dropped, setDropped] = useState(0);
  // remounting the file inputs clears what the browser still shows as selected
  const [inputsKey, setInputsKey] = useState(0);

  async function send() {
    const jobs: { file: File; run: (onPct: (n: number) => void) => Promise<void> }[] = [
      ...photos.map((f, i) => ({ file: f, run: () => uploadPhoto(f, uploadPass, i) })),
      ...(video ? [{ file: video, run: (onPct: (n: number) => void) => uploadVideo(video, uploadPass, onPct) }] : []),
    ];
    if (!jobs.length) return onFinished();
    setBusy(true);
    setRows(jobs.map((j) => ({ name: j.file.name, state: "waiting" })));
    const failed: File[] = [];
    let finalFailures = 0;
    for (const [i, j] of jobs.entries()) {
      setRows((r) => r.map((x, k) => (k === i ? { ...x, state: "uploading" } : x)));
      try {
        await j.run((pct) => setRows((r) => r.map((x, k) => (k === i ? { ...x, pct } : x))));
        setRows((r) => r.map((x, k) => (k === i ? { ...x, state: "done" } : x)));
      } catch (e) {
        if (e instanceof FinalUploadError) finalFailures++;
        else failed.push(j.file);
        setRows((r) => r.map((x, k) => (k === i ? { ...x, state: "failed", error: e instanceof Error ? e.message : "Upload failed." } : x)));
      }
    }
    setBusy(false);
    if (!failed.length && !finalFailures) return onFinished();
    setPhotos(photos.filter((f) => failed.includes(f)));
    setVideo(video && failed.includes(video) ? video : null);
    setDropped(0);
    setInputsKey((k) => k + 1);
    setNotice(
      failed.length
        ? `Your report has been saved, but ${failed.length} file(s) did not upload. You can try them again below, or send them on WhatsApp.`
        : "Your report has been saved. Some files were refused (see above); please send them on WhatsApp if they matter.",
    );
  }

  return (
    <section aria-labelledby="os-evidence" className={cn(box, "space-y-6")}>
      <div>
        <h2 id="os-evidence" ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold uppercase tracking-tight outline-none">
          Add photos{uploads.videos ? " or a video" : ""}
        </h2>
        <p className="mt-2 text-sm text-text-muted">
          Report <span className="text-white">{reference}</span> is saved. Add photos of the product, the packaging and the shipping label.
          {uploads.videos ? " An unboxing video helps, but it is not required." : ""}
        </p>
      </div>
      {uploads.photos && (
        <div>
          <label htmlFor="os-photos" className="inline-flex cursor-pointer items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.16em]">
            <ImagePlus className="size-4 text-brand" aria-hidden="true" /> Photos (up to {MAX_PHOTOS})
          </label>
          <input
            key={`p-${inputsKey}`}
            id="os-photos"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy}
            className="mt-2 block w-full text-sm text-text-muted file:mr-4 file:rounded-sm file:border-0 file:bg-white file:px-4 file:py-2 file:font-heading file:text-xs file:font-semibold file:uppercase file:text-ink"
            onChange={(e) => {
              const all = [...(e.target.files ?? [])];
              setPhotos(all.slice(0, MAX_PHOTOS));
              setDropped(Math.max(0, all.length - MAX_PHOTOS));
            }}
          />
          {photos.length > 0 && (
            <p className="mt-1 text-xs text-text-muted">
              {photos.length} ready: {photos.map((f) => f.name).join(", ")}
              {dropped > 0 && <span className="block text-warning">{dropped} more were left out: a report takes up to {MAX_PHOTOS} photos.</span>}
            </p>
          )}
        </div>
      )}
      {uploads.videos && (
        <div>
          <label htmlFor="os-video" className="inline-flex cursor-pointer items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.16em]">
            <Video className="size-4 text-brand" aria-hidden="true" /> Unboxing video (optional: one at a time, up to {MAX_VIDEOS} per report, 100 MB, 5 minutes)
          </label>
          <input
            key={`v-${inputsKey}`}
            id="os-video"
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            disabled={busy}
            className="mt-2 block w-full text-sm text-text-muted file:mr-4 file:rounded-sm file:border-0 file:bg-white file:px-4 file:py-2 file:font-heading file:text-xs file:font-semibold file:uppercase file:text-ink"
            onChange={(e) => setVideo(e.target.files?.[0] ?? null)}
          />
        </div>
      )}
      {rows.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {rows.map((r, i) => (
            <li key={`${r.name}-${i}`} className={cn(r.state === "failed" ? "text-danger" : r.state === "done" ? "text-success" : "text-text-muted")}>
              {r.state === "done" ? "Uploaded" : r.state === "failed" ? "Failed" : r.state === "uploading" ? "Uploading" : "Waiting"}: {r.error ?? r.name}
              {r.state === "uploading" && r.pct !== undefined && (
                <progress max={100} value={r.pct} aria-label={`Uploading ${r.name}`} className="ml-2 h-1.5 w-24 align-middle accent-brand" />
              )}
            </li>
          ))}
        </ul>
      )}
      {notice && (
        <p role="alert" className="rounded-md border border-warning/50 bg-warning/10 p-3 text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="brand" size="lg" disabled={busy || (!photos.length && !video)} onClick={send}>
          {busy && <Loader2 className="animate-spin" data-icon="inline-start" />}
          Upload
        </Button>
        <Button variant="outline-light" size="lg" disabled={busy} onClick={onFinished}>
          {notice ? "Finish" : "Skip for now"}
        </Button>
        {notice && <WhatsAppButton whatsappNumber={whatsappNumber} variant="outline-light" label="Send on WhatsApp" message={`Hi, photos for problem report ${reference}.`} />}
      </div>
    </section>
  );
}
