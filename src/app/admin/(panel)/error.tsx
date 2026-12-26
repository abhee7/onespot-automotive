"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { captureClientFailure } from "@/lib/monitoring/capture";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => captureClientFailure("admin-error-screen", error), [error]);

  return (
    <div className="mx-auto mt-16 flex max-w-md flex-col items-center rounded-md border border-dashed border-line px-6 py-12 text-center">
      <AlertTriangle className="mb-4 size-8 text-warning" strokeWidth={1.25} />
      <h2 className="font-heading text-xl font-semibold">Something went wrong</h2>
      <p className="mt-2 text-sm text-text-muted">This admin page could not be loaded. Try again; if it keeps happening, check the database connection.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-text-muted">Ref: {error.digest}</p>}
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
