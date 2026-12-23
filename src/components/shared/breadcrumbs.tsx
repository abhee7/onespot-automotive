import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Crumb = { label: string; href?: string };

/** "Home" is always the first crumb, so a "Home" passed in as well is dropped rather than shown twice. */
export function Breadcrumbs({ items: given, className }: { items: Crumb[]; className?: string }) {
  const items = given[0]?.label === "Home" ? given.slice(1) : given;
  const link = "-my-1.5 inline-block rounded-sm py-1.5 max-sm:-my-3 max-sm:py-3 transition-colors hover:text-white";
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-text-muted">
        <li>
          <Link href="/" className={link}>
            Home
          </Link>
        </li>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-2">
              <ChevronRight className="size-3.5 shrink-0 text-text-muted/60" aria-hidden="true" />
              {c.href && !last ? (
                <Link href={c.href} className={link}>
                  {c.label}
                </Link>
              ) : (
                <span className={cn("min-w-0 break-words", last && "text-white")} aria-current={last ? "page" : undefined}>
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
