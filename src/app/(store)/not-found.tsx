import Link from "next/link";

// A product, category or brand that does not exist (notFound() in a store page): shown inside the shop's header and
// footer, so the visitor can carry on browsing. Unmatched URLs still get the root not-found page.
export default function StoreNotFound() {
  return (
    <section aria-labelledby="not-found-title" className="flex min-h-[60vh] items-center justify-center px-6 py-24">
      <div className="max-w-xl text-center">
        <p className="eyebrow justify-center">Error 404</p>
        <h1 id="not-found-title" className="display mt-6 text-5xl sm:text-7xl">
          Wrong turn.
        </h1>
        <p className="mt-6 text-text-muted">
          We could not find that page. The product may have been removed or renamed. Try the shop, or ask us and we will
          check whether we can get it for you.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/shop"
            className="inline-flex h-11 items-center bg-brand px-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-brand-hover"
          >
            Browse the shop
          </Link>
          <Link
            href="/contact"
            className="inline-flex h-11 items-center border border-line px-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] transition-colors hover:border-text"
          >
            Contact us
          </Link>
        </div>
      </div>
    </section>
  );
}
