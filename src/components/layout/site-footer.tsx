import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { BUILD_YOUR_BIKE_PATH } from "@/components/layout/nav-config";
import { NO_RETURNS_PATH, ORDER_SUPPORT_PATH } from "@/content/policies";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { addressHasCity, SHOP_MAP } from "@/lib/site";
import { generalEnquiryMessage, resolveWhatsAppNumber, whatsAppLinkProps } from "@/lib/whatsapp";
import type { CategoryDTO, StoreSettings } from "@/types";

type SiteFooterProps = {
  settings: StoreSettings;
  categories: Pick<CategoryDTO, "name" | "slug">[];
};

type FooterLink = { href: string; label: string; external?: { target?: "_blank"; rel?: string } };

const linkCls =
  "inline-flex min-h-11 items-center text-[0.9375rem] text-text-muted underline-offset-4 transition-colors hover:text-white hover:underline sm:min-h-9";
const headCls = "type-h4 mb-2 text-white sm:mb-3";

function LinkColumn({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <nav aria-label={title}>
      <h2 className={headCls}>{title}</h2>
      <ul>
        {links.map((l) => (
          <li key={l.href}>
            {l.external ? (
              <a href={l.href} {...l.external} className={linkCls}>
                {l.label}
                {l.external.target && <span className="sr-only"> (opens in a new tab)</span>}
              </a>
            ) : (
              <Link href={l.href} className={linkCls}>
                {l.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SiteFooter({ settings, categories }: SiteFooterProps) {
  const socials = [
    { label: "Instagram", url: settings.instagramUrl },
    { label: "Facebook", url: settings.facebookUrl },
    { label: "YouTube", url: settings.youtubeUrl },
  ];
  const location = [settings.city, settings.state].filter(Boolean).join(", ");
  const whatsapp = resolveWhatsAppNumber(settings.whatsappNumber);
  const { href: whatsappHref, ...whatsappProps } = whatsAppLinkProps(generalEnquiryMessage(), whatsapp);

  const shop: FooterLink[] = [
    { href: "/shop", label: "All products" },
    { href: "/categories", label: "Categories" },
    { href: "/brands", label: "Brands" },
    { href: "/shop-by-bike", label: "Shop by bike" },
    { href: BUILD_YOUR_BIKE_PATH, label: "Build your bike" },
  ];
  const support: FooterLink[] = [
    { href: "/contact", label: "Contact us" },
    ...(whatsapp ? [{ href: whatsappHref, label: "WhatsApp", external: whatsappProps }] : []),
    { href: ORDER_SUPPORT_PATH, label: "Check your order or report a problem" },
    { href: `${POWERTRONIC.pagePath}#pt-faq-title`, label: "ECU FAQs" },
  ];
  const policies: FooterLink[] = [
    { href: "/privacy", label: "Privacy" },
    { href: "/shipping", label: "Shipping" },
    { href: NO_RETURNS_PATH, label: "No returns or exchanges, and refunds" },
  ];
  const company: FooterLink[] = [
    { href: "/about", label: "About Onespot" },
    { href: "/modifications", label: "Modifications" },
    { href: "/our-work", label: "Our work" },
  ];

  return (
    <footer className="border-t border-line bg-ink-2">
      <div className="container-x">
        <div className="grid gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:gap-16">
          <div className="flex flex-col gap-10 sm:flex-row sm:justify-between lg:flex-col lg:justify-start">
            <div className="max-w-sm">
              <Logo size="lg" />
              <p className="display type-h3 mt-8 leading-tight">
                Built for riders.
                <br />
                Made for the road.
              </p>
              <p className="mt-4 text-[0.9375rem] leading-relaxed text-text-muted">{settings.description}</p>
            </div>
            <div>
              <h2 className={headCls}>Visit and contact</h2>
              <address className="space-y-2 text-[0.9375rem] not-italic leading-relaxed text-text-muted">
                {settings.addressLine ? (
                  <p className="max-w-xs">
                    <a
                      href={SHOP_MAP.placeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline-offset-4 transition-colors hover:text-white hover:underline"
                    >
                      {settings.addressLine}
                      <span className="sr-only"> (opens Google Maps in a new tab)</span>
                    </a>
                  </p>
                ) : (
                  <p>Address: To be confirmed</p>
                )}
                {!addressHasCity(settings.addressLine, settings.city) && <p>{location}</p>}
                <p>
                  Phone:{" "}
                  {settings.phone ? (
                    <a href={`tel:${settings.phone.replace(/[^+\d]/g, "")}`} className="-my-3 inline-block py-3 text-white underline-offset-4 hover:text-brand hover:underline">
                      {settings.phone}
                    </a>
                  ) : (
                    "To be confirmed"
                  )}
                </p>
                <p>Email: {settings.email ?? "To be confirmed"}</p>
                <p>Hours: {settings.businessHours ?? "To be confirmed"}</p>
              </address>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 md:gap-x-8">
            <LinkColumn title="Shop" links={shop} />
            <LinkColumn title="Customer support" links={support} />
            <LinkColumn title="Policies" links={policies} />
            <LinkColumn title="Company" links={company} />
            {categories.length > 0 && (
              <nav aria-label="Categories" className="col-span-full border-t border-line pt-8">
                <h2 className={headCls}>Categories</h2>
                <ul className="flex flex-wrap gap-x-6">
                  {categories.map((c) => (
                    <li key={c.slug}>
                      <Link href={`/categories/${c.slug}`} className={linkCls}>
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-line py-6 text-sm text-text-muted lg:flex-row lg:items-center lg:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {settings.businessName}. All rights reserved.
          </p>
          <ul aria-label="Social media" className="flex flex-wrap gap-x-6">
            {socials.map((s) => (
              <li key={s.label} className="flex min-h-11 items-center sm:min-h-9">
                {s.url ? (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-heading font-medium text-white underline-offset-4 transition-colors hover:text-brand hover:underline sm:min-h-9"
                  >
                    {s.label}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span>{s.label}: coming soon</span>
                )}
              </li>
            ))}
          </ul>
          <p>{settings.demoMode ? "Demo checkout: payments are not live" : "Pay after we confirm your order"}</p>
        </div>
      </div>
    </footer>
  );
}
