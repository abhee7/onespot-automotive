import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; sslWarned?: boolean };
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Refuses a connection to another machine that would not be encrypted, or not checked against the server's certificate.
 * A missing sslmode only warns: such a value already works today if the server allows it. Never prints the URL.
 */
export function checkDatabaseUrl(connectionString: string): void {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return; // socket paths and other forms are left to the driver (its error hides the value)
  }
  const host = url.searchParams.get("host") ?? url.hostname;
  if (LOCAL_HOSTS.has(host) || host.startsWith("/")) return;
  const modes = url.searchParams.getAll("sslmode").map((m) => m.toLowerCase());
  const ssl = url.searchParams.getAll("ssl").map((m) => m.toLowerCase());
  if (modes.some((m) => m === "disable" || m === "no-verify") || ssl.some((s) => s === "false" || s === "0")) {
    throw new Error("DATABASE_URL turns encryption or certificate checks off for a remote database. Use sslmode=verify-full.");
  }
  if (!modes.length && !ssl.some((s) => s === "true" || s === "1") && !globalForPrisma.sslWarned) {
    globalForPrisma.sslWarned = true;
    console.warn("[db] DATABASE_URL for a remote database has no sslmode. Add sslmode=verify-full so the connection is always encrypted.");
  }
}

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and configure it.");
  }
  checkDatabaseUrl(connectionString);
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
