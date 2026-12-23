import Image from "next/image";
import { Breadcrumbs, type Crumb } from "@/components/shared/breadcrumbs";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  image?: string | null;
  imageAlt?: string;
  breadcrumbs?: Crumb[];
  className?: string;
  children?: React.ReactNode;
};

/**
 * Inner-page header with the page's h1. With a photo it is a tall cinematic band; without one it stays
 * compact, so the page content starts high on the screen.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  image,
  imageAlt = "",
  breadcrumbs,
  className,
  children,
}: PageHeaderProps) {
  return (
    <section className={cn("relative isolate overflow-hidden border-b border-line bg-ink-2", className)}>
      {image ? (
        <>
          <Image
            src={imageUrl(image, 1920)}
            alt={imageAlt}
            fill
            preload
            sizes="100vw"
            className="-z-20 animate-settle object-cover"
          />
          <div aria-hidden="true" className="scrim-page absolute inset-0 -z-10 sm:hidden" />
          <div aria-hidden="true" className="scrim-left absolute inset-0 -z-10 hidden sm:block" />
          <div aria-hidden="true" className="scrim-bottom absolute inset-x-0 bottom-0 -z-10 hidden h-1/2 sm:block" />
        </>
      ) : (
        // the eyebrow's slanted bars, large and barely visible
        <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-1/2 -skew-x-[20deg] justify-end gap-6 md:flex">
          <span className="w-24 bg-white/[0.012]" />
          <span className="w-32 bg-white/[0.018]" />
          <span className="-mr-32 w-72 shrink-0 bg-white/[0.026]" />
        </div>
      )}
      <div className={cn("container-x", image ? "pb-12 pt-10 sm:pb-16 sm:pt-14 lg:pb-20" : "py-10 sm:py-14 lg:py-16")}>
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} className={image ? "mb-20 sm:mb-28 lg:mb-36" : "mb-8"} />}
        {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
        <h1 className="display type-h1 max-w-4xl">{title}</h1>
        {description && (
          <p className={cn("type-lead mt-5 max-w-2xl", image ? "text-white/85" : "text-text-muted")}>{description}</p>
        )}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}
