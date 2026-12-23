import type { Metadata } from "next";
import { ArrowUpRight, Clock, Mail, MapPin, Phone } from "lucide-react";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { ArrowLink } from "@/components/shared/arrow-link";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { ORDER_SUPPORT_PATH } from "@/content/policies";
import { getStoreSettings } from "@/lib/settings";
import { addressHasCity, SHOP_MAP } from "@/lib/site";
import { cn } from "@/lib/utils";
import { generalEnquiryMessage, resolveWhatsAppNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Onespot Automotive in Pune for accessories, installation and custom build enquiries.",
};

const SUBJECTS = ["General", "Product availability", "Installation", "Custom build", "Order support"];
const TBC = "To be confirmed";

const actionLink = "inline-flex min-h-11 items-center gap-1.5 font-heading text-[0.9375rem] font-medium underline-offset-[6px] transition-colors hover:underline";

/** One row of the contact details: icon, label, and the value from Admin > Settings. */
function Detail({ icon: Icon, label, children }: { icon: typeof Phone; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 py-5 first:pt-0 last:pb-0">
      <Icon className="mt-0.5 size-5 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
      <div className="min-w-0">
        <dt className="type-label text-text-muted">{label}</dt>
        <dd className="mt-1 text-base leading-relaxed">{children}</dd>
      </div>
    </div>
  );
}

export default async function ContactPage() {
  const s = await getStoreSettings();
  const wa = resolveWhatsAppNumber(s.whatsappNumber);
  const hours = s.businessHours?.split(/\r?\n|;/).map((h) => h.trim()).filter(Boolean) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Get in touch"
        title="Contact"
        description="Questions about a part, an installation or a custom build? Send us a message and we will reply."
        breadcrumbs={[{ label: "Contact" }]}
      />

      <Section
        aria-labelledby="contact-form"
        space="none"
        className="py-12 sm:py-20 lg:py-24"
        containerClassName="grid gap-12 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14 xl:grid-cols-[minmax(0,1fr)_27rem] xl:gap-24"
      >
        <div className="min-w-0">
          <SectionHeading id="contact-form" eyebrow="Send a message" title="How can we help?" />
          <div className="mt-8 sm:mt-10">
            <EnquiryForm
              type="CONTACT"
              idPrefix="ct"
              subjectOptions={SUBJECTS}
              defaultSubject="General"
              submitLabel="Send message"
              messagePlaceholder="Tell us about your bike and what you need"
            />
          </div>
        </div>

        <aside aria-label="Contact details" className="h-fit space-y-4 lg:sticky lg:top-28">
          {wa && (
            <div className="rounded-panel border border-line bg-surface p-6 shadow-card sm:p-7">
              <h3 className="type-h3">WhatsApp</h3>
              <p className="mt-1.5 text-base text-text-muted">The quickest way to reach us.</p>
              <WhatsAppButton
                whatsappNumber={s.whatsappNumber}
                message={generalEnquiryMessage()}
                label="Chat on WhatsApp"
                variant="outline-light"
                size="xl"
                className="mt-5 w-full"
              />
            </div>
          )}

          <div className="rounded-panel border border-line bg-surface p-6 shadow-card sm:p-7">
            <dl className="divide-y divide-line">
              <Detail icon={Phone} label="Phone">
                {s.phone ? (
                  <a href={`tel:${s.phone.replace(/[^+\d]/g, "")}`} className="-my-2 inline-block py-2 transition-colors hover:text-brand">
                    {s.phone}
                  </a>
                ) : (
                  <span className="text-text-muted">{TBC}</span>
                )}
              </Detail>
              <Detail icon={Mail} label="Email">
                {s.email ? (
                  <a href={`mailto:${s.email}`} className="-my-2 inline-block break-all py-2 transition-colors hover:text-brand">
                    {s.email}
                  </a>
                ) : (
                  <span className="text-text-muted">{TBC}</span>
                )}
              </Detail>
              <Detail icon={Clock} label="Business hours">
                {hours.length > 0 ? (
                  <ul className="space-y-1">
                    {hours.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-text-muted">{TBC}</span>
                )}
              </Detail>
            </dl>
          </div>

          <div className="px-6 pt-2 sm:px-7">
            <h3 className="type-h4">Already ordered?</h3>
            <p className="mt-1 text-[0.9375rem] leading-relaxed text-text-muted">Check your order, or report a damaged, defective, wrong or missing item.</p>
            <ArrowLink href={ORDER_SUPPORT_PATH} tone="brand">
              Go to order support
            </ArrowLink>
          </div>
        </aside>
      </Section>

      <Section
        aria-labelledby="contact-visit"
        tone="ink-2"
        divided
        space="none"
        width={false}
        className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      >
        <div className="flex flex-col justify-center px-5 py-14 sm:px-8 sm:py-20 lg:py-28 lg:pl-[max(3rem,calc(125%-42rem))] lg:pr-14">
          <SectionHeading id="contact-visit" eyebrow="Workshop" title="Visit us" />
          <address className="mt-6 flex gap-3.5 text-lg not-italic leading-relaxed">
            <MapPin className="mt-1 size-5 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
            {s.addressLine ? (
              <span className="min-w-0">{addressHasCity(s.addressLine, s.city) ? s.addressLine : `${s.addressLine}, ${s.city}, ${s.state}`}</span>
            ) : (
              <span className="text-text-muted">
                {TBC} · {s.city}, {s.state}
              </span>
            )}
          </address>
          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-1">
            <a href={SHOP_MAP.directionsUrl} target="_blank" rel="noopener noreferrer" className={cn(actionLink, "text-brand hover:text-white")}>
              Get directions <ArrowUpRight className="size-4" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a href={SHOP_MAP.placeUrl} target="_blank" rel="noopener noreferrer" className={cn(actionLink, "text-white hover:text-brand")}>
              Open in Google Maps <ArrowUpRight className="size-4" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </div>
        <iframe
          src={SHOP_MAP.embedUrl}
          title={`Map: ${s.businessName} workshop`}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          className="block aspect-[4/3] w-full border-0 bg-surface sm:aspect-[16/9] lg:aspect-auto lg:h-full lg:min-h-[30rem]"
        />
      </Section>
    </>
  );
}
