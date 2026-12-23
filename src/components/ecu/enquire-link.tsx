import type { ComponentProps } from "react";
import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolveWhatsAppNumber, whatsAppLinkProps } from "@/lib/whatsapp";

type EnquireLinkProps = {
  message: string;
  label: string;
  /** What the enquiry is about, for screen readers when the same label repeats in a list. */
  about: string;
  whatsappNumber: string | null;
  variant?: ComponentProps<typeof Button>["variant"];
  className?: string;
};

/** WhatsApp enquiry about one listing. Without a business number it says "Contact us" and opens the contact page. */
export function EnquireLink({ message, label, about, whatsappNumber, variant = "brand", className }: EnquireLinkProps) {
  const link = whatsAppLinkProps(message, resolveWhatsAppNumber(whatsappNumber));
  if (!link.target) {
    return (
      <Button asChild variant={variant} size="lg" className={className}>
        <Link href={link.href}>
          <Mail data-icon="inline-start" />
          Contact us
          <span className="sr-only"> about {about}</span>
        </Link>
      </Button>
    );
  }
  return (
    <Button asChild variant={variant} size="lg" className={className}>
      <a {...link}>
        <MessageCircle data-icon="inline-start" />
        {label}
        <span className="sr-only"> about {about} on WhatsApp (opens in a new tab)</span>
      </a>
    </Button>
  );
}
