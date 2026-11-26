import { discountPercent, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type PriceProps = {
  price: number;
  compareAtPrice?: number | null;
  size?: "sm" | "md" | "lg";
  showDiscount?: boolean;
  className?: string;
};

const SIZE = { sm: "text-sm", md: "text-base", lg: "text-2xl sm:text-3xl" } as const;

export function Price({ price, compareAtPrice, size = "md", showDiscount = false, className }: PriceProps) {
  const pct = discountPercent(price, compareAtPrice);
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2", className)}>
      <span className={cn("font-heading font-semibold tabular-nums text-white", SIZE[size])}>{formatINR(price)}</span>
      {pct !== null && compareAtPrice && (
        <>
          <span className="sr-only">Original price</span>
          <s className={cn("tabular-nums text-text-muted", size === "lg" ? "text-base" : "text-xs")}>
            {formatINR(compareAtPrice)}
          </s>
          {showDiscount && (
            <span className="font-heading text-xs font-semibold uppercase tracking-wider text-brand">{pct}% off</span>
          )}
        </>
      )}
    </span>
  );
}
