import "dotenv/config";
import { defineConfig } from "prisma/config";
import { prismaCliUrl } from "./src/lib/db-connection";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI (migrate/seed) prefers a direct connection when the host provides one (e.g. Neon's
    // DATABASE_URL_UNPOOLED); the app runtime uses the pooled DATABASE_URL via the pg adapter.
    // On Supabase that is the session pooler; DATABASE_CA_CERT then holds its certificate authority.
    url: prismaCliUrl(process.env["DATABASE_URL_UNPOOLED"] || process.env["DATABASE_URL"]),
  },
});
