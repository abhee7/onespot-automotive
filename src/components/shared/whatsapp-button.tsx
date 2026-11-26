"use client";

import { MessageCircle } from "lucide-react";
import { logWhatsAppEnquiry } from "@/actions/storefront";
import { Button } from "@/components/ui/button";
import { buildWhatsAppUrl, resolveWhatsAppNumber } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

type WhatsAppButtonProps = {
  message: string;
  label?: string;
  productId?: string;
  /** settings.whatsappNumber, passed from a Server Component. */
  whatsappNumber?: string | null;
  variant?: "brand" | "outline" | "outline-light" | "secondary" | "default" | "ghost";
  size?: "default" | "sm" | "lg" | "xl";
  className?: string;
};

export function WhatsAppButton({
  message,
  label = "Chat on WhatsApp",
  productId,
  whatsappNumber,
  variant = "outline",
  size = "lg",
  className,
}: WhatsAppButtonProps) {
  const href = buildWhatsAppUrl(message, resolveWhatsAppNumber(whatsappNumber));
  return (
    <Button asChild variant={variant} size={size} className={cn(className)}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          if (productId) void logWhatsAppEnquiry(productId).catch(() => {});
        }}
      >
        <MessageCircle data-icon="inline-start" />
        {label}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </Button>
  );
}
