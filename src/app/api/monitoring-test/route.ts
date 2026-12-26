import { NextResponse, type NextRequest } from "next/server";
import { reportError } from "@/lib/audit";
import { db } from "@/lib/db";
import { testErrorsAllowed } from "@/lib/monitoring/test-errors";

export const dynamic = "force-dynamic";

/** Made up. None of it may be readable in Sentry afterwards. */
const PRIVATE = [
  "customer asha.test@example.com",
  "phone +91 98765 43210",
  "card 4111 1111 1111 1111",
  "password=not-a-real-password",
  "rzp_test_NotARealKey123 shpat_notarealkey123 sb_secret_notarealkey123",
  "Authorization: Bearer abcdefghijklmnop123456",
  "postgresql://owner:not-real@ep-test-000000.eu-west-2.aws.neon.tech/shop",
  "https://example.com/reset?token=abc123&email=asha.test@example.com",
].join("; ");

/** Fails on purpose, to check that errors arrive in Sentry. Does not exist on the live site (docs/SENTRY-SETUP.md, section 8). */
export async function GET(request: NextRequest) {
  if (!testErrorsAllowed()) return new NextResponse(null, { status: 404 });
  const kind = request.nextUrl.searchParams.get("kind");
  const label = (request.nextUrl.searchParams.get("label") ?? "").slice(0, 40);
  if (kind === "private") throw new Error(`Sentry test error: private data ${label}; ${PRIVATE}`);
  if (kind === "handled" || kind === "database") {
    try {
      // a read that the database refuses; nothing is written
      if (kind === "database") await db.$queryRaw`SELECT 'made-up value' FROM "TableThatDoesNotExist"`;
      throw new Error(`Sentry test error: handled failure ${label}`);
    } catch (e) {
      return NextResponse.json({ error: await reportError(`monitoring-test.${kind}`, e) }, { status: 500 });
    }
  }
  throw new Error(`Sentry test error: route handler ${label}`);
}
