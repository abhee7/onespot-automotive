import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Crumb = { label: string; href?: string };

/** "Home" is always the first crumb, so a "Home" passed in as well is dropped rather than shown twice. */
export function Breadcrumbs({ items: given, className }: { items: Crumb[]; className?: string }) {
  const items = given[0]?.label === "Home" ? given.slice(1) : given;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 font-heading text-[11px] font-medium uppercase tracking-[0.16em] text-text-muted">
        <li>
          <Link href="/" className="transition-colors hover:text-white">
            Home
          </Link>
        </li>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
              <ChevronRight className="size-3 text-line" aria-hidden="true" />
              {c.href && !last ? (
                <Link href={c.href} className="transition-colors hover:text-white">
                  {c.label}
                </Link>
              ) : (
                <span className={cn(last && "text-white")} aria-current={last ? "page" : undefined}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
