import Link from "next/link";
import { ArrowRight, ChevronDown, Scale } from "lucide-react";
import { ArrowLink } from "@/components/shared/arrow-link";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { ORDER_SUPPORT_PATH, POLICIES_UPDATED, POLICY_LINKS, type Policy } from "@/content/policies";

const para = "mt-4 text-[1.0625rem] leading-[1.75] text-white/80";

/** Renders one policy from src/content/policies.ts, with a table of contents and links to the other policies. */
export function PolicyPage({ policy }: { policy: Policy }) {
  const others = [...POLICY_LINKS.filter((l) => l.href !== policy.href), { href: ORDER_SUPPORT_PATH, label: "Report a problem with an order" }];
  const id = (i: number) => `${policy.slug}-${i}`;

  const contents = (
    <ol className="border-l border-line">
      {policy.sections.map((s, i) => (
        <li key={s.heading}>
          <a
            href={`#${id(i)}`}
            className="-ml-px flex min-h-11 items-center border-l border-transparent py-2 pl-5 text-[0.9375rem] leading-snug text-text-muted transition-colors hover:border-brand hover:text-white lg:min-h-10"
          >
            {s.heading}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <PageHeader eyebrow={policy.eyebrow} title={policy.title} description={policy.description} breadcrumbs={[{ label: policy.title }]}>
        <p className="text-sm text-text-muted">Last updated {POLICIES_UPDATED}.</p>
      </PageHeader>

      <Section
        aria-label={policy.title}
        space="none"
        className="py-10 sm:py-16 lg:py-20"
        containerClassName="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16 xl:gap-24"
      >
        <nav aria-label="On this page" className="hidden h-fit lg:sticky lg:top-28 lg:block">
          <p className="type-label mb-4 text-white">On this page</p>
          {contents}
        </nav>
        <details className="group rounded-card border border-line bg-surface lg:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-card px-5 font-heading text-[0.9375rem] font-medium [&::-webkit-details-marker]:hidden">
            On this page
            <ChevronDown className="size-5 text-text-muted transition-transform duration-300 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <nav aria-label="On this page" className="px-5 pb-5 pt-1">
            {contents}
          </nav>
        </details>

        <div className="max-w-[44rem]">
          {policy.intro?.map((p) => (
            <p key={p} className="mb-10 text-xl leading-relaxed text-white">
              {p}
            </p>
          ))}
          {policy.statement && (
            <aside aria-label="Your consumer rights" className="mb-14 flex gap-4 rounded-panel border border-brand/50 bg-surface p-6 sm:gap-5 sm:p-7">
              <Scale className="mt-1 size-6 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
              <p className="text-[1.0625rem] font-medium leading-[1.7] text-white">{policy.statement}</p>
            </aside>
          )}
          {policy.sections.map((s, i) => (
            <section key={s.heading} aria-labelledby={id(i)} className={i > 0 ? "mt-12 border-t border-line pt-12" : undefined}>
              <h2 id={id(i)} className="scroll-mt-28 font-heading text-[1.5rem] font-semibold leading-tight sm:text-[1.75rem]">
                {s.heading}
              </h2>
              {s.paragraphs?.map((p) => (
                <p key={p} className={para}>
                  {p}
                </p>
              ))}
              {s.bullets && (
                <ul className="mt-5 space-y-3.5">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex gap-4 text-[1.0625rem] leading-[1.7] text-white/80">
                      <span aria-hidden="true" className="mt-[0.8em] h-0.5 w-3 shrink-0 bg-brand" />
                      <span className="min-w-0">{b}</span>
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
                <ArrowLink href={s.link.href} tone="brand" className="mt-4">
                  {s.link.label}
                </ArrowLink>
              )}
            </section>
          ))}
        </div>
      </Section>

      <Section tone="ink-2" space="sm" divided aria-labelledby="other-policies" containerClassName="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16 xl:gap-24">
        <h2 id="other-policies" className="type-h3 lg:pt-4">
          Other policies
        </h2>
        <ul className="max-w-[44rem] divide-y divide-line">
          {others.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="group flex min-h-16 items-center justify-between gap-6 rounded-sm font-heading text-lg font-medium transition-colors hover:text-brand"
              >
                {l.label}
                <ArrowRight
                  className="size-5 shrink-0 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
