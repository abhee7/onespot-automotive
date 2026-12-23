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

const base = "inline-flex h-11 min-w-11 items-center justify-center rounded-lg border px-3 font-heading text-sm font-medium tabular-nums transition-colors";
const idle = "border-line-strong bg-surface hover:border-brand hover:text-brand";

/** On phones: previous, "Page 2 of 47", next. From `sm` the page numbers as well. */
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

  const step = (to: number, rel: "prev" | "next", label: string) => {
    const content = (
      <>
        {rel === "prev" && <ChevronLeft className="size-4" aria-hidden="true" />}
        {label}
        {rel === "next" && <ChevronRight className="size-4" aria-hidden="true" />}
      </>
    );
    return to >= 1 && to <= pageCount ? (
      <Link href={href(to)} rel={rel} className={cn(base, idle, "gap-1.5")}>
        {content}
      </Link>
    ) : (
      <span className={cn(base, "gap-1.5 border-line text-text-muted opacity-60")} aria-disabled="true">
        {content}
      </span>
    );
  };

  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-between gap-2 border-t border-line pt-8 sm:mt-16 sm:justify-center">
      {step(page - 1, "prev", "Previous")}
      <p className="text-sm tabular-nums text-text-muted sm:hidden">
        Page {page} of {pageCount}
      </p>
      <ul className="hidden items-center gap-2 sm:flex">
        {pageList(page, pageCount).map((p, i) =>
          p === "gap" ? (
            <li key={`g${i}`} className="px-1 text-text-muted" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={href(p)}
                aria-label={`Page ${p}`}
                aria-current={p === page ? "page" : undefined}
                className={cn(base, p === page ? "border-brand bg-brand-soft text-white" : idle)}
              >
                {p}
              </Link>
            </li>
          ),
        )}
      </ul>
      {step(page + 1, "next", "Next")}
    </nav>
  );
}
