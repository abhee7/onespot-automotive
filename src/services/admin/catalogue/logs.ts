// Import batches + activity log helpers.
import type { Prisma } from "../../../generated/prisma/client";
import type { Db } from "./types";

export type LogLevel = "INFO" | "WARN" | "ERROR";
export type BatchKind = "SYNC" | "IMPORT" | "IMAGE_UPLOAD" | "PUBLISH" | "POWERTRONIC_IMPORT" | "POWERTRONIC_IMAGE_IMPORT" | "POWERTRONIC_LISTINGS" | "FUELX_EVIDENCE";

export async function startBatch(db: Db, kind: BatchKind, o: { sourceId?: string | null; userId?: string | null; total?: number; notes?: string }) {
  return db.importBatch.create({
    data: { kind, status: "RUNNING", total: o.total ?? 0, notes: o.notes ?? null, sourceId: o.sourceId ?? null, userId: o.userId ?? null },
  });
}

export async function finishBatch(db: Db, id: string, r: { succeeded: number; failed: number; processed?: number; total?: number; notes?: string }) {
  const status = r.failed === 0 ? "COMPLETED" : r.succeeded === 0 && r.failed > 0 ? "FAILED" : "PARTIAL";
  return db.importBatch.update({
    where: { id },
    data: {
      status,
      succeeded: r.succeeded,
      failed: r.failed,
      processed: r.processed ?? r.succeeded + r.failed,
      ...(r.total !== undefined ? { total: r.total } : {}),
      ...(r.notes !== undefined ? { notes: r.notes } : {}),
      finishedAt: new Date(),
    },
  });
}

export type LogInput = {
  level?: LogLevel;
  action: string;
  message: string;
  data?: unknown;
  productId?: string | null;
  userId?: string | null;
  batchId?: string | null;
  sourceProductId?: string | null;
};

function toRow(l: LogInput): Prisma.ImportLogUncheckedCreateInput {
  return {
    level: l.level ?? "INFO",
    action: l.action,
    message: l.message.slice(0, 1000),
    data: l.data === undefined ? undefined : (JSON.parse(JSON.stringify(l.data)) as Prisma.InputJsonValue),
    productId: l.productId ?? null,
    userId: l.userId ?? null,
    batchId: l.batchId ?? null,
    sourceProductId: l.sourceProductId ?? null,
  };
}

export async function writeLog(db: Db, l: LogInput) {
  return db.importLog.create({ data: toRow(l) });
}

export async function writeLogs(db: Db, logs: LogInput[]) {
  if (logs.length === 0) return;
  await db.importLog.createMany({ data: logs.map(toRow) });
}
