// Stops destructive database commands (npm run db:reset) unless every configured database is on this computer.
// Reads .env the same way prisma.config.ts does, and checks DATABASE_URL_UNPOOLED as well as DATABASE_URL.
import "dotenv/config";
import { allDatabases } from "./db-target";

const targets = allDatabases();
const remote = targets.filter((t) => !t.isLocal);
if (!targets.length) {
  console.error("Refusing: DATABASE_URL is not set.");
  process.exit(1);
}
if (remote.length) {
  console.error(`Refusing: this command erases the database, and it points to ${remote.map((t) => t.host).join(", ")}, not this computer.`);
  process.exit(1);
}
console.log(`Local database (${targets[0].host}): OK`);
