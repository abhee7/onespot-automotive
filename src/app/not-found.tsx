import Link from "next/link";
import { connection } from "next/server";

export default async function NotFound() {
  // rendered per request: a page built in advance has no nonce, and the browser would refuse its scripts
  await connection();
  return (
    <main className="flex min-h-[80vh] flex-1 items-center justify-center px-6 py-24">
      <div className="max-w-xl text-center">
        <p className="eyebrow justify-center">Error 404</p>
        <h1 className="display mt-6 text-5xl sm:text-7xl">Wrong turn.</h1>
        <p className="mt-6 text-text-muted">
          The page you&apos;re looking for has moved, been sold out, or never existed. Let&apos;s get you back on the road.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-11 items-center bg-brand px-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-brand-hover"
          >
            Back to home
          </Link>
          <Link
            href="/shop"
            className="inline-flex h-11 items-center border border-line px-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] transition-colors hover:border-text"
          >
            Browse the shop
          </Link>
        </div>
      </div>
    </main>
  );
}
