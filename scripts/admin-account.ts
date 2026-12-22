// Administrator accounts from the command line, for when nobody can do it in the admin (the first Super Admin, a lost phone).
//
//   npx tsx --conditions=react-server scripts/admin-account.ts list
//   npx tsx --conditions=react-server scripts/admin-account.ts make-super --email owner@example.com [--apply]
//   npx tsx --conditions=react-server scripts/admin-account.ts reset-link --email owner@example.com [--apply]
//   npx tsx --conditions=react-server scripts/admin-account.ts reset-mfa  --email owner@example.com [--apply]
//
// Without --apply nothing is written: it only says what would happen. A database that is not on this computer also needs
// --allow-remote. Every change ends the person's sessions where it matters and adds an audit log row (actor role "CLI").
// Uses DATABASE_URL_UNPOOLED, else DATABASE_URL, from .env or the environment; only the host name is ever shown.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { randomToken, sha256 } from "../src/lib/auth/crypto";
import { ADMIN_ROLES, ROLE_LABELS, isAdminRole } from "../src/lib/auth/permissions";
import { cliDatabase, type DbTarget } from "./security/db-target";

const COMMANDS = ["list", "make-super", "reset-link", "reset-mfa"] as const;
type Command = (typeof COMMANDS)[number];
export type Args = { command: Command; email: string | null; apply: boolean; allowRemote: boolean };
const LINK_MINUTES = 30;

export function parseArgs(argv: string[]): Args | string {
  const command = argv[0] as Command;
  if (!COMMANDS.includes(command)) return `Usage: admin-account.ts <${COMMANDS.join("|")}> [--email <address>] [--apply] [--allow-remote]`;
  const i = argv.indexOf("--email");
  const email = i >= 0 ? (argv[i + 1] ?? "").trim().toLowerCase() : null;
  if (command !== "list" && !email?.includes("@")) return `${command} needs --email <address>`;
  return { command, email, apply: argv.includes("--apply"), allowRemote: argv.includes("--allow-remote") };
}

type Log = (line: string) => void;

/** Runs one command and returns the exit code. `db` is a Prisma client (a fake one in tests). */
export async function runAccountCommand(db: PrismaClient, args: Args, target: DbTarget, log: Log = console.log): Promise<number> {
  log(`Database host: ${target.host}${target.isLocal ? " (this computer)" : " (REMOTE)"} · ${args.apply ? "APPLY" : "dry run, nothing is written"}`);
  if (args.apply && !target.isLocal && !args.allowRemote) {
    log("Refusing to write to a database that is not on this computer. Add --allow-remote if that is intended.");
    return 2;
  }

  if (args.command === "list") {
    const users = await db.user.findMany({
      where: { role: { in: [...ADMIN_ROLES] } },
      orderBy: [{ role: "asc" }, { email: "asc" }],
      select: { email: true, role: true, isActive: true, mfaEnabledAt: true, lastLoginAt: true },
    });
    for (const u of users) {
      log(`${u.email}  ${ROLE_LABELS[u.role]}  ${u.isActive ? "active" : "DISABLED"}  two-factor ${u.mfaEnabledAt ? "on" : "off"}  last sign-in ${u.lastLoginAt?.toISOString().slice(0, 16) ?? "never"}`);
    }
    if (!users.length) log("No administrator accounts.");
    return 0;
  }

  const user = await db.user.findUnique({ where: { email: args.email! }, select: { id: true, role: true, isActive: true, mfaEnabledAt: true } });
  if (!user || !isAdminRole(user.role)) {
    log("No administrator account with this email. Customers cannot be changed here.");
    return 1;
  }
  if (!user.isActive) {
    log("This account is disabled. A Super Admin can enable it in the admin first.");
    return 1;
  }

  const plans: Record<Exclude<Command, "list">, string> = {
    "make-super": `Change the role from ${ROLE_LABELS[user.role]} to Super Admin and sign the account out everywhere.`,
    "reset-link": `Create a one-time link to set a new password, valid ${LINK_MINUTES} minutes. Older unused links stop working.`,
    "reset-mfa": "Switch two-factor sign-in off, delete the recovery codes and sign the account out everywhere. A new authenticator is set up at the next sign-in.",
  };
  const command = args.command as Exclude<Command, "list">;
  if (command === "make-super" && user.role === "SUPER_ADMIN") {
    log("This account is already a Super Admin. Nothing to do.");
    return 0;
  }
  if (command === "reset-mfa" && !user.mfaEnabledAt) log("Note: two-factor sign-in is not on for this account.");
  log(`Plan: ${plans[command]}`);
  if (!args.apply) {
    log("Dry run: run again with --apply to do it.");
    return 0;
  }

  const now = new Date();
  const link = await db.$transaction(async (tx) => {
    const auditRow = (action: string, severity: string, summary: string, data?: object) =>
      tx.auditLog.create({ data: { action, severity, summary, actorRole: "CLI", entity: "User", entityId: user.id, requestId: randomUUID(), ip: "cli", ...(data ? { data } : {}) } });
    const signOut = (reason: string) => tx.adminSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now, revokedReason: reason } });

    if (command === "make-super") {
      await tx.user.update({ where: { id: user.id }, data: { role: "SUPER_ADMIN" } });
      await signOut("ROLE_CHANGE");
      await auditRow("ROLE_CHANGE", "ALERT", `Role changed from ${ROLE_LABELS[user.role]} to Super Admin from the command line`, { from: user.role, to: "SUPER_ADMIN" });
      return null;
    }
    if (command === "reset-mfa") {
      await tx.user.update({ where: { id: user.id }, data: { mfaSecret: null, mfaPendingSecret: null, mfaEnabledAt: null, mfaLastStep: null } });
      await tx.mfaRecoveryCode.deleteMany({ where: { userId: user.id } });
      await signOut("MFA_RESET");
      await auditRow("MFA_RESET", "ALERT", "Two-factor sign-in reset from the command line");
      return null;
    }
    // reset-link: the same token format and hash as src/lib/auth/crypto.ts, so the reset page accepts it
    const token = randomToken();
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await tx.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + LINK_MINUTES * 60_000) } });
    await auditRow("PASSWORD_LINK", "WARNING", "One-time password link created from the command line");
    return `/admin/reset#${token}`;
  });

  log("Done.");
  if (link) log(`Open this on the site within ${LINK_MINUTES} minutes (put the site address in front), then close this window:\n  ${link}`);
  return 0;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (typeof args === "string") {
    console.error(args);
    process.exit(1);
  }
  const target = cliDatabase();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: target.url }) });
  try {
    process.exitCode = await runAccountCommand(db, args, target);
  } finally {
    await db.$disconnect();
  }
}

if (/admin-account\.ts$/.test(process.argv[1] ?? "")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : "Failed");
    process.exit(1);
  });
}
