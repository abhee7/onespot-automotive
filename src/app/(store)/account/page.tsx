import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, PackageSearch } from "lucide-react";
import { signOutAction, signOutEverywhereAction } from "@/actions/account";
import { LineThumb } from "@/components/cart/cart-parts";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAccount } from "@/lib/account/session";
import { db } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { ORDER_STATUS_TEXT } from "@/lib/order-status";
import { getStoreSettings } from "@/lib/settings";
import { accountOrders } from "@/services/account";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const account = await requireAccount();
  const orders = await accountOrders(db, account.customerId, (await getStoreSettings()).demoMode);
  return (
    <>
      <PageHeader eyebrow="Your account" title="Your orders" breadcrumbs={[{ label: "Your account" }]} />
      <Section
        aria-label="Your account"
        space="none"
        className="py-10 sm:py-16 lg:py-20"
        containerClassName="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-20"
      >
        <div className="min-w-0">
          {orders.length === 0 ? (
            <EmptyState as="h2" icon={PackageSearch} title="No orders yet" description="Orders you place with this email address appear here." action={{ href: "/shop", label: "Shop the collection" }} />
          ) : (
            <ul className="space-y-4">
              {orders.map((o) => {
                const count = o.items.reduce((n, i) => n + i.quantity, 0);
                return (
                  <li key={o.orderNumber}>
                    <Link href={`/account/orders/${o.orderNumber}`} className="flex items-center gap-4 rounded-panel border border-line bg-surface p-5 shadow-card transition-colors hover:border-brand sm:gap-6 sm:p-6">
                      <LineThumb src={o.items[0]?.imageUrl ?? null} sizes="80px" className="size-16 sm:size-20" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className="whitespace-nowrap font-heading font-semibold tabular-nums">{o.orderNumber}</span>
                          <Badge variant={o.status === "DELIVERED" ? "success" : "neutral"}>{ORDER_STATUS_TEXT[o.status] ?? o.status}</Badge>
                          {o.isDemo && <Badge variant="warning">Demo</Badge>}
                        </p>
                        <p className="mt-2 truncate text-[0.9375rem] text-text-muted">{o.items.map((i) => i.productName).join(", ")}</p>
                        <p className="mt-1 text-sm tabular-nums text-text-muted">
                          {formatDate(o.createdAt)} · {count} {count === 1 ? "item" : "items"} · <span className="text-white">{formatINR(o.total)}</span>
                        </p>
                      </div>
                      <ChevronRight className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside aria-label="Account details" className="h-fit lg:sticky lg:top-28 lg:border-l lg:border-line lg:pl-8 xl:pl-10">
          <h2 className="type-h4">Signed in as</h2>
          <p className="mt-3 break-all text-base text-text-muted">{account.email}</p>
          <div className="mt-6 flex flex-col items-start gap-3">
            <form action={signOutAction}>
              <Button type="submit" variant="outline-light" size="lg">
                Sign out
              </Button>
            </form>
            <form action={signOutEverywhereAction}>
              <button type="submit" className="min-h-11 text-[0.9375rem] text-text-muted underline underline-offset-4 transition-colors hover:text-brand">
                Sign out on all devices
              </button>
            </form>
          </div>
          <p className="mt-6 border-t border-line pt-6 text-[0.9375rem] leading-relaxed text-text-muted">
            To change your password, sign out and use “Forgot password”. To correct your details or delete your account,{" "}
            <Link href="/contact" className="text-white underline underline-offset-4 transition-colors hover:text-brand">
              contact us
            </Link>
            .
          </p>
        </aside>
      </Section>
    </>
  );
}
