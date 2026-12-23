import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: { href: string; label: string };
  as?: "h1" | "h2" | "h3";
  className?: string;
  /** Extra actions, e.g. a "Clear filters" button. */
  children?: React.ReactNode;
};

/** Says plainly that there is nothing here yet, and offers one way on. */
export function EmptyState({ icon: Icon, title, description, action, as: Heading = "h3", className, children }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-panel border border-line bg-ink-2 px-6 py-14 text-center sm:py-20",
        className,
      )}
    >
      {Icon && <Icon className="mb-5 size-9 text-brand" strokeWidth={1.25} aria-hidden="true" />}
      <Heading className="type-h3 text-balance">{title}</Heading>
      {description && <p className="mt-3 max-w-md text-[0.9375rem] leading-relaxed text-text-muted">{description}</p>}
      {(action || children) && (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {action && (
            <Button asChild variant="brand" size="lg">
              <Link href={action.href}>{action.label}</Link>
            </Button>
          )}
          {children}
        </div>
      )}
    </div>
  );
}
