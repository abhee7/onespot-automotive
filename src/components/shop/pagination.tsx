import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { hrefFor, type UrlState } from "./shop-query";

function pageList(page: number, count: number): (number | "gap")[] {
  const set = new Set([1, count, page, page - 1, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

const base =
  "inline-flex h-10 min-w-10 items-center justify-center rounded-md border border-line px-3 font-heading text-xs font-semibold uppercase tracking-[0.12em] tabular-nums transition-colors";

export function Pagination({
  basePath,
  state,
  page,
  pageCount,
}: {
  basePath: string;
  state: UrlState;
  page: number;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;
  const href = (p: number) => hrefFor(basePath, { ...state, page: p });
  return (
    <nav aria-label="Pagination" className="mt-14 flex flex-wrap items-center justify-center gap-2 border-t border-line pt-8">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" scroll className={cn(base, "gap-1 hover:border-brand hover:text-brand")}>
          <ChevronLeft className="size-4" aria-hidden="true" /> Prev
        </Link>
      ) : (
        <span className={cn(base, "gap-1 text-text-muted opacity-50")} aria-disabled="true">
          <ChevronLeft className="size-4" aria-hidden="true" /> Prev
        </span>
      )}
      {pageList(page, pageCount).map((p, i) =>
        p === "gap" ? (
          <span key={`g${i}`} className="px-1 text-text-muted" aria-hidden="true">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={cn(base, p === page ? "border-brand bg-brand text-ink" : "hover:border-white")}
          >
            {p}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link href={href(page + 1)} rel="next" className={cn(base, "gap-1 hover:border-brand hover:text-brand")}>
          Next <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <span className={cn(base, "gap-1 text-text-muted opacity-50")} aria-disabled="true">
          Next <ChevronRight className="size-4" aria-hidden="true" />
        </span>
      )}
    </nav>
  );
}
