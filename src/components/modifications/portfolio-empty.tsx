import { ArrowLink } from "@/components/shared/arrow-link";
import { ContactAction } from "@/components/modifications/contact-action";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

const WAYS_ON = [
  { href: "/modifications", label: "What we fit and build" },
  { href: "/shop-by-bike", label: "Parts for your bike" },
  { href: "/categories", label: "All categories" },
];

/** Honest empty state for the photo wall: no placeholder builds, one way to talk to us and a few ways on. */
export function PortfolioEmpty({ whatsappNumber, className }: { whatsappNumber: string | null; className?: string }) {
  return (
    <div
      className={cn(
        "grid overflow-hidden rounded-panel border border-line bg-ink-2 lg:grid-cols-[1.5fr_1fr]",
        className,
      )}
    >
      <div className="p-6 py-10 sm:p-12 lg:p-16">
        <h2 className="display type-h2 max-w-xl">Our build portfolio is being updated</h2>
        <p className="type-body mt-5 max-w-lg text-text-muted">
          We are putting together photos of completed work, and only our own builds will appear here. Planning a
          modification or installation? Send us an enquiry and we will talk it through with you.
        </p>
        <ContactAction
          whatsappNumber={whatsappNumber}
          message={generalEnquiryMessage("a modification or custom build")}
          className="mt-9"
        />
      </div>
      <nav
        aria-label="More to explore"
        className="flex flex-col justify-center border-t border-line p-6 sm:px-12 lg:border-l lg:border-t-0 lg:p-12"
      >
        <ul className="divide-y divide-line">
          {WAYS_ON.map((w) => (
            <li key={w.href}>
              <ArrowLink href={w.href} className="w-full justify-between py-4">
                {w.label}
              </ArrowLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
