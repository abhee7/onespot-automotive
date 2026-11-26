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

/** Inner-page hero band. Sits under the (transparent-then-solid) fixed header, so it pads for it. */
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
    <section className={cn("relative isolate overflow-hidden border-b border-line bg-surface", className)}>
      {image && (
        <>
          <Image
            src={imageUrl(image, 1920)}
            alt={imageAlt}
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover opacity-60"
          />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/60 to-ink/30" />
        </>
      )}
      <div className="container-x pb-14 pt-16 sm:pb-20 sm:pt-24">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} className="mb-8" />}
        {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
        <h1 className="display max-w-4xl text-5xl sm:text-6xl lg:text-7xl">{title}</h1>
        {description && <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">{description}</p>}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}

