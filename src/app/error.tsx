"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { StatusScreen } from "@/components/layout/status-screen";
import { Button } from "@/components/ui/button";
import { captureClientFailure } from "@/lib/monitoring/capture";

export default function RouteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    captureClientFailure("error-screen", error);
  }, [error]);

  return (
    <main className="flex min-h-svh flex-1 flex-col">
      <StatusScreen
        eyebrow="Something went wrong"
        title="Engine stalled"
        text="We hit an unexpected problem loading this page. Please try again in a moment. If it keeps happening, call or message us and we will help with your order."
        note={error.digest ? <p className="type-small mt-4 font-mono text-white/75">Ref: {error.digest}</p> : null}
        top={<Logo />}
      >
        <Button type="button" variant="brand" size="xl" onClick={() => retry()}>
          Try again
        </Button>
        <Button asChild variant="outline-light" size="xl">
          <Link href="/">Back to home</Link>
        </Button>
      </StatusScreen>
    </main>
  );
}
