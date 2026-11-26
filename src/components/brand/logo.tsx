import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Official Onespot Automotive circular badge (cropped from the owner-supplied logo, unaltered). */
export const LOGO_SRC = "/images/brand/onespot-logo.png";

type LogoProps = {
  size?: "sm" | "md" | "lg";
  /** "full" = badge + wordmark (default); "badge" = circular badge only. */
  variant?: "full" | "badge";
  /** Render as a link to the homepage. */
  asLink?: boolean;
  priority?: boolean;
  className?: string;
};

const SIZES = {
  sm: { badge: 36, word: "text-lg", sub: "text-[8px]" },
  md: { badge: 48, word: "text-xl md:text-2xl", sub: "text-[8px] md:text-[9px]" },
  lg: { badge: 104, word: "text-3xl", sub: "text-[10px]" },
} as const;

/** Circular badge only (white disc with the full Onespot artwork). */
export function LogoBadge({ size, className, priority }: { size: number; className?: string; priority?: boolean }) {
  return (
    <Image
      src={LOGO_SRC}
      alt="Onespot Automotive logo"
      width={size}
      height={size}
      priority={priority}
      sizes={`${size}px`}
      className={cn("shrink-0 rounded-full", className)}
    />
  );
}

/** Brand lock-up: the official badge with the ONESPOT / AUTOMOTIVE wordmark for legibility at small sizes. */
export function Logo({ size = "md", variant = "full", asLink = true, priority, className }: LogoProps) {
  const s = SIZES[size];
  const mark = (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <LogoBadge size={s.badge} priority={priority} className="ring-1 ring-white/10" />
      {variant === "full" ? (
        <span className="inline-flex flex-col leading-none">
          <span className={cn("font-heading font-bold uppercase italic tracking-[-0.02em] text-brand", s.word)}>Onespot</span>
          <span className={cn("mt-1 font-heading font-semibold uppercase tracking-[0.38em] text-white", s.sub)}>Automotive</span>
        </span>
      ) : null}
    </span>
  );

  if (!asLink) return mark;
  return (
    <Link href="/" aria-label="Onespot Automotive — home" className="inline-flex rounded-full">
      {mark}
    </Link>
  );
}
