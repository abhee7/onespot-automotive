import Link from "next/link";
import { ArrowRight, Scale } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { ORDER_SUPPORT_PATH, POLICIES_UPDATED, POLICY_LINKS, type Policy } from "@/content/policies";
import { cn } from "@/lib/utils";

const para = "mt-4 text-base leading-relaxed text-text-muted";

/** Renders one policy from src/content/policies.ts, with links to the other policies. */
export function PolicyPage({ policy }: { policy: Policy }) {
  const others = POLICY_LINKS.filter((l) => l.href !== policy.href);
  return (
    <>
      <PageHeader eyebrow={policy.eyebrow} title={policy.title} description={policy.description} breadcrumbs={[{ label: policy.title }]} />

      <section aria-label={policy.title} className="py-16 sm:py-24">
        <div className="container-x grid gap-14 lg:grid-cols-[1fr_16rem] lg:gap-20">
          <div className="max-w-3xl">
            {policy.intro?.map((p) => (
              <p key={p} className="mb-12 text-lg leading-relaxed text-white/90">
                {p}
              </p>
            ))}
            {policy.sections.map((s, i) => (
              <section key={s.heading} aria-labelledby={`${policy.slug}-${i}`} className={cn("border-line", i > 0 && "mt-12 border-t pt-12")}>
                <h2 id={`${policy.slug}-${i}`} className="font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">
                  {s.heading}
                </h2>
                {s.paragraphs?.map((p) => (
                  <p key={p} className={para}>
                    {p}
                  </p>
                ))}
                {s.bullets && (
                  <ul className="mt-4 space-y-3">
                    {s.bullets.map((b) => (
                      <li key={b} className="flex gap-3 text-base leading-relaxed text-text-muted">
                        <span aria-hidden="true" className="mt-[0.7em] h-[2px] w-3 shrink-0 bg-brand" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {s.after?.map((p) => (
                  <p key={p} className={para}>
                    {p}
                  </p>
                ))}
                {s.link && (
                  <Link
                    href={s.link.href}
                    className="mt-5 inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.16em] text-brand transition-colors hover:text-white"
                  >
                    {s.link.label} <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
              </section>
            ))}
            {policy.statement && (
              <aside aria-label="Your consumer rights" className="mt-14 flex gap-4 rounded-md border border-brand/50 bg-brand/10 p-5 sm:p-6">
                <Scale className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
                <p className="text-sm leading-relaxed text-white sm:text-base">{policy.statement}</p>
              </aside>
            )}
            <p className="mt-14 border-t border-line pt-6 text-xs text-text-muted">Last updated {POLICIES_UPDATED}.</p>
          </div>

          <nav aria-label="Other policies" className="h-fit lg:sticky lg:top-28">
            <h2 className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">Other policies</h2>
            <ul className="mt-4 space-y-3">
              {others.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm transition-colors hover:text-brand">
                    {l.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={ORDER_SUPPORT_PATH} className="text-sm transition-colors hover:text-brand">
                  Report a problem with an order
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </section>
    </>
  );
}
