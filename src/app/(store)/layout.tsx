import { CartDrawer } from "@/components/cart/cart-drawer";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { toNavCategories } from "@/components/layout/nav-config";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { accountsEnabled } from "@/lib/account/config";
import { MAINTENANCE_BAR, maintenanceMode } from "@/lib/maintenance";
import { getStoreSettings } from "@/lib/settings";
import { getBikeBrands, getCategories } from "@/services/catalog";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [settings, categories, bikeBrands] = await Promise.all([getStoreSettings(), getCategories(), getBikeBrands()]);
  const paused = !!maintenanceMode();
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-5 focus:py-3 focus:font-heading focus:text-sm focus:font-semibold focus:text-ink"
      >
        Skip to content
      </a>
      {(paused || settings.announcementEnabled) && <AnnouncementBar text={paused ? MAINTENANCE_BAR : settings.announcement} />}
      <SiteHeader accounts={accountsEnabled()} bikeBrands={bikeBrands} categories={toNavCategories(categories)} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter settings={settings} categories={categories} />
      <CartDrawer freeShippingThreshold={settings.freeShippingThreshold} shippingFlatFee={settings.shippingFlatFee} />
    </>
  );
}
