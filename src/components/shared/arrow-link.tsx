import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

type ArrowLinkProps = {
  href: string;
  children: React.ReactNode;
  /** "brand" for the key link of a block, "plain" (white) when several sit together. */
  tone?: "brand" | "plain";
  className?: string;
};

/** Text link with an arrow, for "View all" and "Learn more". Internal routes only. */
export function ArrowLink({ href, children, tone = "plain", className }: ArrowLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group/arrow inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-lg font-heading text-[0.9375rem] font-medium underline-offset-[6px] transition-colors hover:underline",
        tone === "brand" ? "text-brand hover:text-white" : "text-white hover:text-brand",
        className,
      )}
    >
      {children}
      <ArrowRight
        className="size-4 shrink-0 transition-transform duration-300 ease-out-expo group-hover/arrow:translate-x-1"
        aria-hidden="true"
      />
    </Link>
  );
}
