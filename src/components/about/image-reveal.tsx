"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type ImageRevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** Direction the image is unveiled from. */
  from?: "bottom" | "left" | "right";
};

const HIDDEN = {
  bottom: "inset(100% 0% 0% 0%)",
  left: "inset(0% 100% 0% 0%)",
  right: "inset(0% 0% 0% 100%)",
};

/** Clip-path wipe + gentle settle-zoom for photographs. Static for reduced-motion users. */
export function ImageReveal({ children, className, delay = 0, from = "bottom" }: ImageRevealProps) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={cn("relative overflow-hidden", className)}>{children}</div>;
  return (
    <motion.div
      className={cn("relative overflow-hidden", className)}
      initial={{ clipPath: HIDDEN[from] }}
      whileInView={{ clipPath: "inset(0% 0% 0% 0%)" }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 1.1, delay, ease: [0.77, 0, 0.18, 1] }}
    >
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1.15 }}
        whileInView={{ scale: 1 }}
        viewport={{ once: true, margin: "0px 0px -10% 0px" }}
        transition={{ duration: 1.6, delay, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
