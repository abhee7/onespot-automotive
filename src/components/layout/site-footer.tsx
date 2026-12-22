import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ORDER_SUPPORT_PATH, POLICY_LINKS } from "@/content/policies";
import { addressHasCity, NAV_LINKS, SHOP_MAP } from "@/lib/site";
import type { CategoryDTO, StoreSettings } from "@/types";

type SiteFooterProps = {
  settings: StoreSettings;
  categories: Pick<CategoryDTO, "name" | "slug">[];
};

const linkCls = "text-sm text-text-muted transition-colors hover:text-white";
const headCls = "mb-5 font-heading text-xs font-semibold uppercase tracking-[0.2em] text-white";

export function SiteFooter({ settings, categories }: SiteFooterProps) {
  const socials = [
    { label: "Instagram", url: settings.instagramUrl },
    { label: "Facebook", url: settings.facebookUrl },
    { label: "YouTube", url: settings.youtubeUrl },
  ];
  const location = [settings.city, settings.state].filter(Boolean).join(", ");

  return (
    <footer className="border-t border-line bg-ink">
      <div className="container-x grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1.2fr] lg:gap-10">
        <div className="max-w-sm">
          <Logo size="lg" />
          <p className="mt-6 font-heading text-sm font-semibold uppercase tracking-[0.14em] text-white">
            Built for riders. Made for the road.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">{settings.description}</p>
        </div>

        <nav aria-label="Footer">
          <h2 className={headCls}>Explore</h2>
          <ul className="space-y-3">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkCls}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/powertronic" className={linkCls}>
                PowerTRONIC ECU
              </Link>
            </li>
            <li>
              <Link href="/brands/race-dynamics/powertronic" className={linkCls}>
                PowerTRONIC by motorcycle
              </Link>
            </li>
            <li>
              <Link href="/brands/race-dynamics/fuelx" className={linkCls}>
                FuelX by motorcycle
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Categories">
          <h2 className={headCls}>Categories</h2>
          <ul className="space-y-3">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/categories/${c.slug}`} className={linkCls}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Customer support">
          <h2 className={headCls}>Customer support</h2>
          <ul className="space-y-3">
            <li>
              <Link href="/contact" className={linkCls}>
                Contact us
              </Link>
            </li>
            <li>
              <Link href={ORDER_SUPPORT_PATH} className={linkCls}>
                Report a problem with an order
              </Link>
            </li>
            {POLICY_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkCls}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className={headCls}>Visit &amp; contact</h2>
          <address className="space-y-3 text-sm not-italic text-text-muted">
            {settings.addressLine ? (
              <p>
                <a href={SHOP_MAP.placeUrl} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-white">
                  {settings.addressLine}
                </a>
              </p>
            ) : (
              <p>Address: To be confirmed</p>
            )}
            {!addressHasCity(settings.addressLine, settings.city) && <p>{location}</p>}
            <p>
              Phone:{" "}
              {settings.phone ? (
                <a href={`tel:${settings.phone.replace(/[^+\d]/g, "")}`} className="transition-colors hover:text-white">
                  {settings.phone}
                </a>
              ) : (
                "To be confirmed"
              )}
            </p>
            <p>Email: {settings.email ?? "To be confirmed"}</p>
            <p>Hours: {settings.businessHours ?? "To be confirmed"}</p>
          </address>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
            {socials.map((s) => (
              <li key={s.label}>
                {s.url ? (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-heading text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:text-brand"
                  >
                    {s.label}
                  </a>
                ) : (
                  <span
                    aria-disabled="true"
                    className="font-heading text-xs font-semibold uppercase tracking-[0.16em] text-text-muted/60"
                  >
                    {s.label} <span className="font-normal normal-case tracking-normal">· coming soon</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="container-x flex flex-col gap-2 py-6 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {settings.businessName}. All rights reserved.
          </p>
          <ul aria-label="Policies" className="flex flex-wrap gap-x-5 gap-y-2">
            {POLICY_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="font-heading uppercase tracking-[0.14em]">{settings.demoMode ? "Demo checkout — payments not live" : "Pay after we confirm your order"}</p>
        </div>
      </div>
    </footer>
  );
}
