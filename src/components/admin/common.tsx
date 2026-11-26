import Link from "next/link";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { stockState } from "@/lib/format";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-heading text-2xl font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Thumb({ src, alt = "", className }: { src?: string | null; alt?: string; className?: string }) {
  return (
    <div className={cn("flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-surface-2", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <ImageOff className="size-4 text-text-muted" aria-hidden />
      )}
    </div>
  );
}

const TONES = {
  green: "border-success/30 bg-success/10 text-success",
  amber: "border-warning/30 bg-warning/10 text-warning",
  red: "border-danger/30 bg-danger/10 text-danger",
  blue: "border-sky-400/30 bg-sky-400/10 text-sky-400",
  orange: "border-brand/30 bg-brand/10 text-brand",
  violet: "border-violet-400/30 bg-violet-400/10 text-violet-400",
  gray: "border-line bg-surface-2 text-text-muted",
} as const;
type Tone = keyof typeof TONES;

export function Pill({ tone = "gray", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <Badge variant="outline" className={cn("font-medium", TONES[tone], className)}>
      {children}
    </Badge>
  );
}

const ORDER_TONE: Record<string, Tone> = {
  PENDING: "amber",
  CONFIRMED: "blue",
  PROCESSING: "violet",
  SHIPPED: "orange",
  DELIVERED: "green",
  CANCELLED: "red",
};
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

export function OrderStatusBadge({ status }: { status: string }) {
  return <Pill tone={ORDER_TONE[status] ?? "gray"}>{label(status)}</Pill>;
}

export function PaymentBadge({ status }: { status: string }) {
  const t: Tone = status === "PAID" ? "green" : status === "REFUNDED" ? "violet" : "amber";
  return <Pill tone={t}>{status === "DEMO_UNPAID" ? "Demo – unpaid" : label(status)}</Pill>;
}

const ENQ_TONE: Record<string, Tone> = { NEW: "orange", IN_PROGRESS: "blue", RESOLVED: "green", CLOSED: "gray" };
export function EnquiryStatusBadge({ status }: { status: string }) {
  return <Pill tone={ENQ_TONE[status] ?? "gray"}>{label(status)}</Pill>;
}

export function EnquiryTypeBadge({ type }: { type: string }) {
  return <Pill tone="gray">{label(type)}</Pill>;
}

export function StockBadge({ stock, threshold }: { stock: number; threshold: number }) {
  const s = stockState(stock, threshold);
  if (s === "out-of-stock") return <Pill tone="red">Out of stock</Pill>;
  if (s === "low-stock") return <Pill tone="amber">Low stock</Pill>;
  return <Pill tone="green">In stock</Pill>;
}

export function ActiveBadge({ active, on = "Active", off = "Inactive" }: { active: boolean; on?: string; off?: string }) {
  return <Pill tone={active ? "green" : "gray"}>{active ? on : off}</Pill>;
}

export function EmptyRow({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-14 text-center text-sm text-text-muted">
        {message}
      </td>
    </tr>
  );
}

function hrefWith(basePath: string, params: Record<string, string | string[] | undefined>, page: number) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val && k !== "page") sp.set(k, val);
  }
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function Pagination({
  basePath,
  params,
  page,
  pageCount,
  total,
}: {
  basePath: string;
  params: Record<string, string | string[] | undefined>;
  page: number;
  pageCount: number;
  total: number;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-text-muted">
      <span>
        {total} result{total === 1 ? "" : "s"} · Page {page} of {pageCount}
      </span>
      <div className="flex items-center gap-1.5">
        <Button asChild variant="outline" size="sm" disabled={page <= 1} className={page <= 1 ? "pointer-events-none opacity-50" : ""}>
          <Link href={hrefWith(basePath, params, page - 1)} aria-label="Previous page" aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined}>
            <ChevronLeft /> Prev
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className={page >= pageCount ? "pointer-events-none opacity-50" : ""}>
          <Link href={hrefWith(basePath, params, page + 1)} aria-label="Next page" aria-disabled={page >= pageCount} tabIndex={page >= pageCount ? -1 : undefined}>
            Next <ChevronRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function TableCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-md border border-border bg-card", className)}>{children}</div>;
}
