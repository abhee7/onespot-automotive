import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { DemoBadge } from "@/components/shared/demo-badge";
import { PageHeader } from "@/components/shared/page-header";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { getStoreSettings } from "@/lib/settings";
import { generalEnquiryMessage, resolveWhatsAppNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Onespot Automotive in Pune for accessories, installation and custom build enquiries.",
};

const SUBJECTS = ["General", "Product availability", "Installation", "Custom build", "Order support"];
const TBC = "To be confirmed";

function InfoCard({ icon: Icon, label, children }: { icon: typeof Phone; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 rounded-md border border-line bg-surface p-5">
      <Icon className="mt-0.5 size-5 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
      <div className="min-w-0">
        <h3 className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">{label}</h3>
        <div className="mt-1.5 text-sm">{children}</div>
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

      <section aria-label="Contact" className="py-16 sm:py-24">
        <div className="container-x grid gap-14 lg:grid-cols-[1.3fr_1fr] lg:gap-20">
          <div>
            <p className="eyebrow mb-4">Send a message</p>
            <h2 className="display text-3xl sm:text-4xl">How can we help?</h2>
            <div className="mt-8">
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

          <aside aria-label="Contact details" className="space-y-4">
            <InfoCard icon={Phone} label="Phone">
              {s.phone ? (
                <a href={`tel:${s.phone.replace(/[^+\d]/g, "")}`} className="transition-colors hover:text-brand">
                  {s.phone}
                </a>
              ) : (
                <span className="text-text-muted">{TBC}</span>
              )}
            </InfoCard>
            <InfoCard icon={Mail} label="Email">
              {s.email ? (
                <a href={`mailto:${s.email}`} className="break-all transition-colors hover:text-brand">
                  {s.email}
                </a>
              ) : (
                <span className="text-text-muted">{TBC}</span>
              )}
            </InfoCard>
            <InfoCard icon={MapPin} label="Workshop">
              {s.addressLine ? (
                <address className="not-italic">
                  {s.addressLine}, {s.city}, {s.state}
                </address>
              ) : (
                <span className="text-text-muted">
                  {TBC} · {s.city}, {s.state}
                </span>
              )}
            </InfoCard>
            <InfoCard icon={Clock} label="Business hours">
              {hours.length > 0 ? (
                <ul className="space-y-1">
                  {hours.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              ) : (
                <span className="text-text-muted">{TBC}</span>
              )}
            </InfoCard>

            <div className="rounded-md border border-line bg-surface p-5">
              <h3 className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">WhatsApp</h3>
              <p className="mt-1.5 text-sm text-text-muted">
                {wa ? "The quickest way to reach us." : "WhatsApp number to be confirmed. The button opens WhatsApp so you can pick a contact."}
              </p>
              <WhatsAppButton
                whatsappNumber={s.whatsappNumber}
                message={generalEnquiryMessage()}
                label="Chat on WhatsApp"
                variant="brand"
                size="lg"
                className="mt-4 w-full"
              />
            </div>

            <div
              role="img"
              aria-label="Map placeholder"
              className="flex aspect-[16/10] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-line bg-surface px-6 text-center"
            >
              <MapPin className="size-7 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
              <p className="max-w-xs text-sm text-text-muted">Map will be added once the workshop address is confirmed.</p>
              <DemoBadge label="Placeholder" />
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
