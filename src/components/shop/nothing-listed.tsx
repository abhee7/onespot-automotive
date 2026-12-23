import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/shared/chip";
import Link from "next/link";

type Props = {
  title: string;
  text: string;
  whatsappMessage: string;
  whatsappNumber: string | null;
  /** Places that do have products right now. */
  linksTitle: string;
  links: { href: string; label: string; count: number }[];
};

/** A category or brand without public products: says so, offers to ask the shop, and points at what is available. */
export function NothingListed({ title, text, whatsappMessage, whatsappNumber, linksTitle, links }: Props) {
  return (
    <div className="grid overflow-hidden rounded-panel border border-line bg-ink-2 lg:grid-cols-[1.3fr_1fr]">
      <div className="p-7 sm:p-10 lg:p-14">
        <h2 className="type-h3 text-balance sm:text-3xl">{title}</h2>
        <p className="type-body mt-4 max-w-lg text-text-muted">{text}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <WhatsAppButton whatsappNumber={whatsappNumber} message={whatsappMessage} label="Ask on WhatsApp" variant="brand" />
          <Button asChild variant="surface" size="lg">
            <Link href="/shop">See all products</Link>
          </Button>
        </div>
      </div>
      {links.length > 0 && (
        <div className="border-t border-line p-7 sm:p-10 lg:border-l lg:border-t-0 lg:p-14">
          <h3 className="type-h4">{linksTitle}</h3>
          <ul className="mt-5 flex flex-wrap gap-2.5">
            {links.map((l) => (
              <li key={l.href}>
                <Chip href={l.href} count={l.count}>
                  {l.label}
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
