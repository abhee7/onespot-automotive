import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI (migrate/seed) prefers a direct connection when the host provides one (e.g. Neon's
    // DATABASE_URL_UNPOOLED); the app runtime uses the pooled DATABASE_URL via the pg adapter.
    url: process.env["DATABASE_URL_UNPOOLED"] || process.env["DATABASE_URL"],
  },
});
