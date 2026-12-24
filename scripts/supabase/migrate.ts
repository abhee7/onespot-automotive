// Creates or updates the tables of the new database with the migrations of this project.
//   npx tsx scripts/supabase/migrate.ts             shows what is missing
//   npx tsx scripts/supabase/migrate.ts --apply     applies it (never resets, never deletes)
// A database that is not on this computer also needs --allow-remote. Refuses Neon, except for the way back.
import { spawnSync } from "node:child_process";
import { connect, flag, requireEmpty, run, writableTarget } from "./lib";

run("migrate.ts", async () => {
  const target = writableTarget();
  const apply = flag("apply");
  if (target.mustBeEmpty) {
    const client = await connect(target);
    await requireEmpty(client).finally(() => client.end());
  }
  console.log(`${apply ? "Applying migrations to" : "Migrations of"} the database on ${target.host}`);
  const r = spawnSync(`npx prisma migrate ${apply ? "deploy" : "status"}`, { shell: true, stdio: "inherit", env: { ...process.env, DATABASE_URL_UNPOOLED: target.url } });
  if (!apply) console.log("Nothing was changed. Add --apply to apply what is missing.");
  return apply ? (r.status ?? 1) : 0;
});
