import { z } from "zod";

const idSchema = z.string().trim().min(1).max(64);

/** Zod check for record ids passed to server actions as bare arguments. */
export function validId(id: unknown): id is string {
  return idSchema.safeParse(id).success;
}

const INVALID_ID = "Invalid record id.";
export const invalidId = () => fail(INVALID_ID);

export type AdminResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string[] | undefined>;
      /** Refused because stock moved since the form was opened: the stored stock now, by product or variant id. */
      stockNow?: Record<string, number>;
      /** High-risk action refused until the person confirms who they are (see useConfirmedAction). */
      reauth?: true;
    };

export function fail(error: string, fieldErrors?: Record<string, string[] | undefined>): { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> } {
  return { ok: false, error, fieldErrors };
}

export const needsReauth = () => ({ ok: false as const, error: "Please confirm it is you, then try again.", reauth: true as const });

export function zodFail(err: z.ZodError) {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fail("Please fix the highlighted fields.", fieldErrors);
}

/** Empty string -> null */
export function nn(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
}

export function isUniqueError(e: unknown): e is { code: "P2002"; meta?: { target?: string | string[] } } {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}
