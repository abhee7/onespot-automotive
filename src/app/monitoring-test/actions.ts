"use server";

import { notFound } from "next/navigation";
import { testErrorsAllowed } from "@/lib/monitoring/test-errors";

export async function throwInServerAction(label: unknown): Promise<void> {
  if (!testErrorsAllowed()) notFound(); // an action can be called without its page
  throw new Error(`Sentry test error: server action ${String(label).slice(0, 40)}`);
}
