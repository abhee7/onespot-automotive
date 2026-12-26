import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { testErrorsAllowed } from "@/lib/monitoring/test-errors";
import { TestButtons } from "./test-buttons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Monitoring test", robots: { index: false, follow: false } };

/** Throws on purpose, to check that errors arrive in Sentry. Does not exist on the live site (docs/SENTRY-SETUP.md, section 8). */
export default async function MonitoringTestPage({ searchParams }: { searchParams: Promise<{ throw?: string; label?: string }> }) {
  if (!testErrorsAllowed()) notFound();
  const { throw: where, label = "" } = await searchParams;
  if (where === "page") throw new Error(`Sentry test error: server page ${label.slice(0, 40)}`);
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="font-heading text-2xl font-semibold">Monitoring test</h1>
      <p className="mt-2 text-sm text-text-muted">Each button causes one real error. It should appear in Sentry within a minute.</p>
      <TestButtons />
    </main>
  );
}
