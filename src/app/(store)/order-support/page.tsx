import type { Metadata } from "next";
import Link from "next/link";
import { OrderSupport } from "@/components/order-support/order-support";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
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
        title="Check an order or report a problem"
        description={`Look up your order to see its status. Damaged, defective, wrong or missing item? Please tell us within ${DAMAGE_REPORT_HOURS} hours of delivery. Later reports are still reviewed.`}
        breadcrumbs={[{ label: "Order support" }]}
      />
      <Section
        aria-label="Order support"
        space="none"
        className="py-10 sm:py-16 lg:py-20"
        containerClassName="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-20"
      >
        <OrderSupport initialOrderNumber={order} whatsappNumber={settings.whatsappNumber} />
        <aside aria-label="What to send" className="h-fit text-[0.9375rem] leading-relaxed text-text-muted lg:sticky lg:top-28 lg:border-l lg:border-line lg:pl-8 xl:pl-10">
          <h2 className="type-h4 text-white">What helps us with a problem report</h2>
          <ul className="mt-4 space-y-3">
            {[
              "Your order number.",
              "Clear photos of the product.",
              "Photos of the packaging and the shipping label.",
              "An unboxing video, if you have one. It helps, but it is not required.",
              "A short description of the problem.",
            ].map((t) => (
              <li key={t} className="flex gap-3.5">
                <span aria-hidden="true" className="mt-[0.75em] h-0.5 w-3 shrink-0 bg-brand" />
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-6 border-t border-line pt-6 text-white">Please keep the item and all its packaging until we have looked into it.</p>
          <p className="mt-4">
            Photos and videos are stored privately. Only our staff can see them. Read the{" "}
            <Link href={NO_RETURNS_PATH} className="text-white underline underline-offset-4 transition-colors hover:text-brand">
              No Returns or Exchanges policy
            </Link>
            .
          </p>
        </aside>
      </Section>
    </>
  );
}
