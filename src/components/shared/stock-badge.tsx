import { stockState } from "@/lib/format";
import { cn } from "@/lib/utils";

type StockBadgeProps = {
  stock: number;
  lowStockThreshold: number;
  /** Hide the label when comfortably in stock (cards). */
  hideInStock?: boolean;
  className?: string;
};

export function StockBadge({ stock, lowStockThreshold, hideInStock = false, className }: StockBadgeProps) {
  const state = stockState(stock, lowStockThreshold);
  if (state === "in-stock" && hideInStock) return null;
  const config = {
    "in-stock": { label: "In stock", dot: "bg-success", text: "text-text-muted" },
    "low-stock": { label: `Only ${stock} left`, dot: "bg-warning", text: "text-warning" },
    "out-of-stock": { label: "Out of stock", dot: "bg-danger", text: "text-danger" },
  }[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-heading text-[11px] font-medium uppercase tracking-[0.12em]",
        config.text,
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", config.dot)} />
      {config.label}
    </span>
  );
}
