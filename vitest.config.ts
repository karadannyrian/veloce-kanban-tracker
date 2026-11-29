import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("./", import.meta.url));
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // Order matters: specific module replacements first, generic "@/" last.
    // The guard/RBAC tests run the REAL requireMembership + runAction pipeline
    // against in-memory replacements for the DB, session and Next runtime.
    alias: [
      { find: /^@\/lib\/db$/, replacement: at("./tests/mocks/db.ts") },
      { find: /^@\/lib\/session$/, replacement: at("./tests/mocks/session.ts") },
      { find: /^next\/cache$/, replacement: at("./tests/mocks/next-cache.ts") },
      { find: /^next\/navigation$/, replacement: at("./tests/mocks/next-navigation.ts") },
      { find: /^@\//, replacement: root },
    ],
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
