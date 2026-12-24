// The check after a copy: structure, links between rows, and every value. Reads only. Any problem means: do not switch.
//   npx tsx scripts/supabase/validate.ts --from backups/supabase-export-...
//   npx tsx scripts/supabase/validate.ts --live
import { checkIntegrity } from "./check-integrity";
import { compareData, expectedFromArguments, report, saveReport } from "./compare-data";
import { connect, database, run } from "./lib";
import { verifySchema } from "./verify-schema";

run("validate.ts", async () => {
  const target = database("TARGET");
  const { expected, dir } = await expectedFromArguments();
  console.log(`Checking the database on ${target.host}`);
  const structure = await verifySchema();
  const client = await connect(target);
  const rows = await checkIntegrity(client);
  const values = await compareData(client, expected);
  await client.end();
  const text = [
    report(expected, target.host, values),
    "## Structure and access",
    ...(structure.length ? structure.map((p) => `- PROBLEM: ${p}`) : ["- No problems"]),
    "",
    "## Links and totals",
    ...(rows.problems.length ? rows.problems.map((p) => `- PROBLEM: ${p}`) : ["- No problems"]),
    ...rows.facts.map(([label, n]) => `- ${label}: ${n}`),
    "",
  ].join("\n");
  for (const [label, list] of [["structure and access", structure], ["links and totals", rows.problems], ["rows and values", values.problems]] as const) {
    console.log(`  ${list.length ? "PROBLEM" : "OK     "}  ${label}`);
    for (const p of list) console.log(`           ${p}`);
  }
  console.log(`Report: ${saveReport(dir, text)}`);
  const bad = structure.length + rows.problems.length + values.problems.length;
  console.log(bad ? "\nNOT READY. Do not switch to this database." : "\nReady: nothing was found wrong.");
  return bad ? 1 : 0;
});
