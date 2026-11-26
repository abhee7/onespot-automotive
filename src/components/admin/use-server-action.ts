"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import type { AdminResult } from "@/actions/admin/result";

/** Runs a server action, toasts the outcome, and refreshes server data. */
export function useServerAction() {
  const router = useRouter();
  const [pending, start] = useTransition();

  function run<T = undefined>(
    fn: () => Promise<AdminResult<T>>,
    opts: {
      success?: string;
      refresh?: boolean;
      onSuccess?: (r: Extract<AdminResult<T>, { ok: true }>) => void;
      onError?: () => void;
    } = {},
  ) {
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          if (opts.success) toast.success(opts.success);
          if (opts.refresh !== false) router.refresh();
          opts.onSuccess?.(r as Extract<AdminResult<T>, { ok: true }>);
        } else {
          toast.error(r.error);
          opts.onError?.();
        }
      } catch {
        toast.error("Something went wrong. Please try again.");
        opts.onError?.();
      }
    });
  }
  return { run, pending };
}
