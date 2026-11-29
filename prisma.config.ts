import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma 7 reads connection details from this file, not from schema.prisma.
// Migrations need a direct (non-pooled) connection; the app runtime uses
// DATABASE_URL (pooled) through the Neon driver adapter in lib/db.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
