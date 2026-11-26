import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoProps = {
  size?: "sm" | "md" | "lg";
  /** Render as a link to the homepage. */
  asLink?: boolean;
  className?: string;
};

const SIZES = {
  sm: { word: "text-lg", sub: "text-[8px]", dot: "size-1.5" },
  md: { word: "text-2xl", sub: "text-[9px]", dot: "size-2" },
  lg: { word: "text-4xl", sub: "text-[11px]", dot: "size-3" },
} as const;

/** Typographic wordmark: ONESPOT with an orange "spot" and AUTOMOTIVE descriptor. */
export function Logo({ size = "md", asLink = true, className }: LogoProps) {
  const s = SIZES[size];
  const mark = (
    <span className={cn("inline-flex flex-col leading-none", className)}>
      <span className={cn("font-heading font-bold uppercase tracking-[-0.04em] text-white", s.word)}>
        ONE
        <span className="text-white">SP</span>
        <span className="relative inline-block">
          O
          <span
            aria-hidden="true"
            className={cn("absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand", s.dot)}
          />
        </span>
        T
      </span>
      <span
        className={cn(
          "mt-1 flex items-center gap-1.5 font-heading font-medium uppercase tracking-[0.42em] text-text-muted",
          s.sub,
        )}
      >
        <span aria-hidden="true" className="h-px w-3 bg-brand" />
        Automotive
      </span>
    </span>
  );

  if (!asLink) return mark;
  return (
    <Link href="/" aria-label="Onespot Automotive — home" className="inline-flex rounded-sm">
      {mark}
    </Link>
  );
}
