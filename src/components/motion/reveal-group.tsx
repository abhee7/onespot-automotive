import type { ComponentProps, ReactNode } from "react";
import { InView } from "@/components/motion/in-view";
import { cn } from "@/lib/utils";

/**
 * Block whose items rise in one after another, once, when the block is first scrolled to. One observer for the whole
 * group. For a grid taller than the screen use a group per row. Not for the first screen.
 */
export function RevealGroup(props: ComponentProps<typeof InView>) {
  return <InView {...props} />;
}

type RevealItemProps = {
  children: ReactNode;
  /** Position in the group. The delay stops growing after the fourth item. */
  index?: number;
  as?: "div" | "li";
  className?: string;
};

/** One item of a <RevealGroup>: fade and 20px rise. */
export function RevealItem({ children, index = 0, as: Tag = "div", className }: RevealItemProps) {
  return (
    <Tag
      data-reveal=""
      style={index > 0 ? { transitionDelay: `${Math.min(index, 3) * 70}ms` } : undefined}
      className={cn(
        "transform-[translateY(20px)] opacity-0 transition-[opacity,transform] duration-600 ease-out-expo group-data-inview/inview:transform-none group-data-inview/inview:opacity-100",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
