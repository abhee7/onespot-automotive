import "server-only";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { sendSecurityAlert } from "@/lib/email";
import { captureServerFailure } from "@/lib/monitoring/server";
import { requestMeta } from "@/lib/request-meta";

export type AuditActor = { id: string; role: string };
export type AuditEntry = {
  /** Upper-case verb phrase, e.g. LOGIN, PRODUCT_DELETE, ORDER_PAYMENT. */
  action: string;
  actor?: AuditActor | null;
  result?: "SUCCESS" | "FAILURE" | "DENIED";
  severity?: "INFO" | "WARNING" | "ALERT";
  entity?: string;
  entityId?: string | null;
  /** Plain sentence for the log screen. No customer names, contact details or secrets: rows can never be removed. */
  summary?: string;
  data?: Record<string, unknown>;
};

const SECRET = /pass|secret|token|otp|cookie|card|cvv|authorization|recovery|api.?key|hash/i;
const PERSONAL = /^(email|phone|name|customerName|address|line1|line2|pincode|notes?|message)$/i;

/** Drops anything that must not be kept for ever, whatever the caller passed. */
export function safeData(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.slice(0, 300);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (depth > 3) return "…";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => safeData(v, depth + 1)) as Prisma.InputJsonValue;
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 50)
        .map(([k, v]) => [k, SECRET.test(k) || PERSONAL.test(k) ? "[hidden]" : safeData(v, depth + 1)]),
    ) as Prisma.InputJsonValue;
  }
  return String(value).slice(0, 100);
}

/**
 * Adds one row to the append-only audit log.
 * With `tx` the row is part of the caller's transaction: if it cannot be written, the change is rolled back too.
 * Without it a logging failure is reported but does not break the request.
 */
export async function audit(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
  const { ip, requestId } = await requestMeta();
  const row = {
    action: entry.action,
    result: entry.result ?? "SUCCESS",
    severity: entry.severity ?? "INFO",
    actorId: entry.actor?.id ?? null,
    actorRole: entry.actor?.role ?? null,
    entity: entry.entity ?? null,
    entityId: entry.entityId ?? null,
    summary: entry.summary?.slice(0, 500) ?? null,
    data: entry.data ? (safeData(entry.data) ?? undefined) : undefined,
    ip,
    requestId,
  };
  if (tx) await tx.auditLog.create({ data: row });
  else {
    try {
      await db.auditLog.create({ data: row });
    } catch (e) {
      console.error("[audit] could not write", row.action, requestId, errorLabel(e));
      captureServerFailure("audit", e, requestId.slice(-12));
    }
  }
  if (row.severity !== "INFO") {
    // one line per event for whatever collects the server logs; no personal data
    console.warn(JSON.stringify({ type: "security", severity: row.severity, action: row.action, result: row.result, actorId: row.actorId, entity: row.entity, entityId: row.entityId, requestId }));
  }
  if (row.severity === "ALERT") {
    const send = () => sendSecurityAlert(row.action, row.summary ?? row.action, requestId);
    try {
      after(send); // the person signing in does not wait for the email
    } catch {
      await send(); // outside a request (scripts, tests)
    }
  }
}

/** What went wrong without the query values that database errors carry (names, phones, addresses). */
export function errorLabel(e: unknown): string {
  if (!(e instanceof Error)) return "unknown error";
  const code = (e as { code?: unknown }).code;
  return typeof code === "string" ? `${e.name} ${code}` : e.name;
}

/** Logs an unexpected error safely, sends it to Sentry and returns a message with a reference the owner can quote. */
export async function reportError(where: string, e: unknown): Promise<string> {
  const { requestId } = await requestMeta();
  const reference = requestId.slice(-12);
  console.error(`[${where}] failed`, errorLabel(e), requestId);
  captureServerFailure(where, e, reference);
  return `Something went wrong. Please try again. (Reference ${reference})`;
}

/** Already taken, still in use, no longer there: the person gets a clear answer and nothing is broken. */
const EXPECTED_CODES = ["P2002", "P2003", "P2025"];

/** For handlers with their own answer to the person: reports the error unless it is one of the ordinary cases. */
export async function reportUnexpected(where: string, e: unknown): Promise<void> {
  if (EXPECTED_CODES.includes(String((e as { code?: unknown } | null)?.code))) return;
  await reportError(where, e);
}
