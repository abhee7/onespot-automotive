import { discountPercent, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type PriceProps = {
  price: number;
  compareAtPrice?: number | null;
  size?: "sm" | "md" | "lg";
  showDiscount?: boolean;
  className?: string;
};

const SIZE = { sm: "text-sm", md: "text-base sm:text-lg", lg: "text-3xl sm:text-4xl" } as const;
const WAS = { sm: "text-[0.8125rem]", md: "text-[0.8125rem] sm:text-sm", lg: "text-base sm:text-lg" } as const;

/** Current price; the higher original price is struck through only when it really is higher. */
export function Price({ price, compareAtPrice, size = "md", showDiscount = false, className }: PriceProps) {
  const pct = discountPercent(price, compareAtPrice);
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("font-heading font-semibold tabular-nums tracking-tight text-white", SIZE[size])}>{formatINR(price)}</span>
      {pct !== null && compareAtPrice && (
        <>
          <span className="sr-only">Original price</span>
          <s className={cn("tabular-nums text-text-muted", WAS[size])}>{formatINR(compareAtPrice)}</s>
          {showDiscount && pct > 0 && <span className="font-heading text-sm font-semibold text-brand">{pct}% off</span>}
        </>
      )}
    </span>
  );
}
