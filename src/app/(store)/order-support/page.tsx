import type { Metadata } from "next";
import Link from "next/link";
import { OrderSupport } from "@/components/order-support/order-support";
import { PageHeader } from "@/components/shared/page-header";
import { DAMAGE_REPORT_HOURS, NO_RETURNS_PATH, ORDER_SUPPORT_PATH } from "@/content/policies";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Report a problem with an order",
  description: "Tell Onespot Automotive about a damaged, defective, wrong or missing item, with photos and an optional unboxing video.",
  alternates: { canonical: ORDER_SUPPORT_PATH },
  robots: { index: false, follow: true },
};

export default async function OrderSupportPage({ searchParams }: PageProps<"/order-support">) {
  const [sp, settings] = await Promise.all([searchParams, getStoreSettings()]);
  const order = typeof sp.order === "string" ? sp.order.slice(0, 30) : "";
  return (
    <>
      <PageHeader
        eyebrow="Customer support"
        title="Report a problem with an order"
        description={`Damaged, defective, wrong or missing item? Please tell us within ${DAMAGE_REPORT_HOURS} hours of delivery. Later reports are still reviewed.`}
        breadcrumbs={[{ label: "Report a problem" }]}
      />
      <section className="py-14 sm:py-20">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_20rem] lg:gap-16">
          <OrderSupport initialOrderNumber={order} whatsappNumber={settings.whatsappNumber} />
          <aside aria-label="What to send" className="h-fit space-y-5 rounded-md border border-line bg-surface p-6 text-sm leading-relaxed text-text-muted lg:sticky lg:top-28">
            <h2 className="font-heading text-xs font-semibold uppercase tracking-[0.18em] text-white">What helps us</h2>
            <ul className="space-y-2">
              <li>Your order number.</li>
              <li>Clear photos of the product.</li>
              <li>Photos of the packaging and the shipping label.</li>
              <li>An unboxing video, if you have one. It helps, but it is not required.</li>
              <li>A short description of the problem.</li>
            </ul>
            <p>Please keep the item and all its packaging until we have looked into it.</p>
            <p>
              Photos and videos are stored privately. Only our staff can see them. Read the{" "}
              <Link href={NO_RETURNS_PATH} className="text-white underline underline-offset-4 hover:text-brand">
                No Returns or Exchanges policy
              </Link>
              .
            </p>
          </aside>
        </div>
      </section>
    </>
  );
}
