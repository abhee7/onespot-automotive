import { ArrowLink } from "@/components/shared/arrow-link";
import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: { href: string; label: string };
  align?: "left" | "center";
  as?: "h1" | "h2";
  /** For aria-labelledby on the surrounding <Section>. */
  id?: string;
  className?: string;
};

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  align = "left",
  as: Tag = "h2",
  id,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-10",
        align === "center" && "items-center text-center md:flex-col md:items-center md:gap-5",
        className,
      )}
    >
      <div className={cn("max-w-3xl", align === "center" && "mx-auto")}>
        {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
        <Tag id={id} className={cn("display", Tag === "h1" ? "type-h1" : "type-h2")}>
          {title}
        </Tag>
        {description && (
          <p className={cn("type-body mt-4 max-w-xl text-text-muted", align === "center" && "mx-auto")}>{description}</p>
        )}
      </div>
      {action && <ArrowLink href={action.href}>{action.label}</ArrowLink>}
    </div>
  );
}
