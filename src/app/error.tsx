"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function RouteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] flex-1 items-center justify-center px-6 py-24">
      <div className="max-w-xl text-center">
        <p className="eyebrow justify-center">Something went wrong</p>
        <h1 className="display mt-6 text-4xl sm:text-6xl">Engine stalled.</h1>
        <p className="mt-6 text-text-muted">
          We hit an unexpected problem loading this page. Please try again in a moment. If it keeps happening, call or message
          us and we will help with your order.
        </p>
        {error.digest ? <p className="mt-3 font-mono text-xs text-text-muted">Ref: {error.digest}</p> : null}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex h-11 items-center bg-brand px-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-brand-hover"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center border border-line px-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] transition-colors hover:border-text"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
