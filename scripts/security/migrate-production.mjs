// Part of `npm run vercel-build`. Only the production deployment changes the database structure: preview builds
// must never migrate the shared database. Elsewhere it says so and does nothing.
import { execSync } from "node:child_process";

if (process.env.VERCEL_ENV === "production") {
  console.log("Production build: applying database migrations (prisma migrate deploy)");
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
} else {
  console.log(`Skipping database migrations: VERCEL_ENV is "${process.env.VERCEL_ENV ?? "not set"}", not "production".`);
}
