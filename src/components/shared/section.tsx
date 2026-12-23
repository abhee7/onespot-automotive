import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const WIDTH = { wide: "container-x", narrow: "container-narrow", text: "container-text" } as const;
const TONE = { ink: "bg-ink", "ink-2": "bg-ink-2" } as const;
const SPACE = { default: "section-y", sm: "section-y-sm", none: "" } as const;

type ContainerProps = ComponentProps<"div"> & { width?: keyof typeof WIDTH };

/** Centred page column with the standard side padding: wide 1440px, narrow 1040px, text 760px. */
export function Container({ width = "wide", className, ...props }: ContainerProps) {
  return <div className={cn(WIDTH[width], className)} {...props} />;
}

type SectionProps = ComponentProps<"section"> & {
  /** Alternate "ink" and "ink-2" down a page instead of drawing boxes around sections. */
  tone?: keyof typeof TONE;
  space?: keyof typeof SPACE;
  /** Width of the inner container, or false when the section lays itself out (full-bleed). */
  width?: keyof typeof WIDTH | false;
  /** Hairline above the section. */
  divided?: boolean;
  containerClassName?: string;
};

/** Page section with the standard vertical rhythm. Give it aria-labelledby or aria-label. */
export function Section({
  tone = "ink",
  space = "default",
  width = "wide",
  divided = false,
  className,
  containerClassName,
  children,
  ...props
}: SectionProps) {
  return (
    <section className={cn("relative", TONE[tone], SPACE[space], divided && "border-t border-line", className)} {...props}>
      {width === false ? children : <div className={cn(WIDTH[width], containerClassName)}>{children}</div>}
    </section>
  );
}
