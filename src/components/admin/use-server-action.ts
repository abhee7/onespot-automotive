"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import type { AdminResult } from "@/actions/admin/result";
import { captureClientFailure } from "@/lib/monitoring/capture";
import { runConfirmed } from "./reauth";

/** Runs a server action (asking the person to confirm who they are when it needs that), toasts the outcome, and refreshes server data. */
export function useServerAction() {
  const router = useRouter();
  const [pending, start] = useTransition();

  function run<T = undefined>(
    fn: () => Promise<AdminResult<T>>,
    opts: {
      success?: string;
      refresh?: boolean;
      onSuccess?: (r: Extract<AdminResult<T>, { ok: true }>) => void;
      onError?: (r?: Extract<AdminResult<T>, { ok: false }>) => void;
    } = {},
  ) {
    start(async () => {
      try {
        const r = await runConfirmed(fn);
        if (r.ok) {
          if (opts.success) toast.success(opts.success);
          if (opts.refresh !== false) router.refresh();
          opts.onSuccess?.(r as Extract<AdminResult<T>, { ok: true }>);
        } else {
          toast.error(r.error);
          opts.onError?.(r as Extract<AdminResult<T>, { ok: false }>);
        }
      } catch (e) {
        unstable_rethrow(e); // a signed-out session redirects to the sign-in page
        captureClientFailure("admin-action", e);
        toast.error("Something went wrong. Please try again.");
        opts.onError?.();
      }
    });
  }
  return { run, pending };
}
