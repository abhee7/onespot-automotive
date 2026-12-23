import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type FeatureTileProps = {
  title: string;
  description?: string;
  icon?: LucideIcon;
  /** Makes the whole tile a link. */
  href?: string;
  as?: "h2" | "h3" | "h4";
  className?: string;
  children?: React.ReactNode;
};

/** Icon, title and short text on a card: services, steps, reasons, contact options. */
export function FeatureTile({ title, description, icon: Icon, href, as: Heading = "h3", className, children }: FeatureTileProps) {
  return (
    <div className={cn("group card-surface relative flex h-full flex-col p-6 sm:p-7", href && "card-link", className)}>
      {Icon && <Icon className="mb-6 size-7 text-brand" strokeWidth={1.5} aria-hidden="true" />}
      <Heading className="type-h4">
        {href ? (
          <Link
            href={href}
            className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand"
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </Heading>
      {description && <p className="mt-2 text-[0.9375rem] leading-relaxed text-text-muted">{description}</p>}
      {children}
      {href && (
        <span className="mt-auto pt-6" aria-hidden="true">
          <ArrowRight className="size-5 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand" />
        </span>
      )}
    </div>
  );
}
