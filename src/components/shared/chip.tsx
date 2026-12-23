import Link from "next/link";
import { cn } from "@/lib/utils";

/** Chip look for elements that are not a <Chip>, such as a filter <button aria-pressed>. */
export function chipClass({ active = false, interactive = true }: { active?: boolean; interactive?: boolean } = {}) {
  return cn(
    "inline-flex min-h-8 items-center gap-2 rounded-full border px-3.5 font-heading text-sm font-medium whitespace-nowrap",
    interactive && "min-h-11 transition-colors sm:min-h-10",
    active ? "border-brand bg-brand-soft text-white" : "border-line-strong bg-surface text-white/90",
    interactive && !active && "hover:border-brand hover:text-white",
  );
}

type ChipProps = {
  children: React.ReactNode;
  /** With an href the chip is a link; without one it is a plain label. */
  href?: string;
  active?: boolean;
  /** Real number of results, shown after the label. */
  count?: number;
  className?: string;
};

/** Rounded pill for categories, bikes and facets. For status labels use <Badge>. */
export function Chip({ children, href, active = false, count, className }: ChipProps) {
  const body = (
    <>
      {children}
      {count != null && <span className={cn("text-[0.8125rem] tabular-nums", active ? "text-brand" : "text-text-muted")}>{count}</span>}
    </>
  );
  if (!href) return <span className={cn(chipClass({ active, interactive: false }), className)}>{body}</span>;
  return (
    <Link href={href} aria-current={active ? "true" : undefined} className={cn(chipClass({ active }), className)}>
      {body}
    </Link>
  );
}
