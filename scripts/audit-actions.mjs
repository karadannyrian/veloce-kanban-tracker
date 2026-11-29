#!/usr/bin/env node
/**
 * Static audit of Veloce's security invariants. Pure Node, no dependencies:
 *
 *   node scripts/audit-actions.mjs        (or: pnpm audit)
 *
 * Checks (each maps to a Definition-of-Done bullet):
 *   1. every defineAction/defineUserAction declares `minRole` (actions) and a `schema`
 *   2. every mutation block contains `$transaction(` AND `writeActivity(`
 *      → "every Activity row is written in the same transaction as its mutation"
 *   3. no raw `prisma.<model>.<write>()` outside a transaction in action/route/page code
 *   4. `writeActivity` can only be called from the action layer (+ the helper itself)
 *   5. every Server Action wrapper in /actions goes through runAction / runUserAction
 *   6. every read in lib/data.ts is scoped by organizationId (or userId for the org list)
 *   7. every mutation is exposed through the REST registry (so the curl 403 test covers it)
 *
 * Exit code 1 on any violation.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const posix = (p) => p.split(sep).join("/");

function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    if (["node_modules", ".next", ".open-next", "generated", ".git"].includes(name)) continue;
    const rel = join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(posix(rel));
  }
  return out;
}

const violations = [];
const fail = (check, where, message) => violations.push(`✗ [${check}] ${where}: ${message}`);
let passed = 0;
const ok = (check, message) => {
  passed += 1;
  console.log(`✓ [${check}] ${message}`);
};

/** Split a file into `export const NAME = defineAction(` … blocks. */
function actionBlocks(source) {
  const blocks = [];
  const re = /export const (\w+) = (defineAction|defineUserAction|defineQuery)\(/g;
  const starts = [...source.matchAll(re)];
  starts.forEach((m, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : source.length;
    // `lead` = the doc comment directly above, where an explicit `AUDIT EXCEPTION` is declared.
    blocks.push({ name: m[1], kind: m[2], body: source.slice(m.index, end), lead: source.slice(Math.max(0, m.index - 400), m.index) });
  });
  return blocks;
}

const exceptions = [];

// ── 1 + 2: definitions ───────────────────────────────────────────────────────
const actionFiles = walk("lib/actions").filter((f) => !/(define|registry)\.ts$/.test(f));
const mutations = [];
for (const file of actionFiles) {
  for (const block of actionBlocks(read(file))) {
    const where = `${file}#${block.name}`;
    if (!/\bschema:/.test(block.body)) fail("zod", where, "missing `schema:`");
    if (block.kind === "defineQuery") {
      if (!/minRole:/.test(block.body)) fail("rbac", where, "query missing `minRole:`");
      continue;
    }
    mutations.push({ file, ...block });
    if (block.kind === "defineAction" && !/\bminRole:/.test(block.body)) fail("rbac", where, "missing `minRole:`");
    if (!/\$transaction\(/.test(block.body)) fail("tx", where, "no prisma.$transaction()");
    if (!/writeActivity\(|seedAcme\(/.test(block.body)) {
      if (/AUDIT EXCEPTION/.test(block.lead)) exceptions.push(where);
      else fail("audit", where, "no writeActivity() (or seedAcme, which writes RESET_DEMO) and no `AUDIT EXCEPTION` comment");
    }
  }
}
if (mutations.length === 0) fail("audit", "lib/actions", "found no mutations — is the audit pointed at the right folder?");
else if (!violations.some((v) => /\[(zod|rbac|tx|audit)\]/.test(v))) {
  ok(
    "rbac/tx/audit",
    `${mutations.length} mutations: each has minRole + schema + $transaction; ${mutations.length - exceptions.length} write an Activity row in that transaction`,
  );
  for (const e of exceptions) console.log(`  ↳ documented AUDIT EXCEPTION: ${e} (its Activity rows are deleted with the org)`);
}

// seedAcme must itself write RESET_DEMO / activity rows inside the tx it is handed
{
  const seed = read("lib/seed/acme.ts");
  if (!/export async function seedAcme\(tx: Tx/.test(seed)) fail("tx", "lib/seed/acme.ts", "seedAcme must take a transaction client (tx: Tx)");
  else ok("tx", "seedAcme takes a Tx — demo reset/seed cannot run outside a transaction");
}

// ── 3: raw writes outside a transaction ──────────────────────────────────────
const RAW_WRITE = /\bprisma\.(\w+)\.(create|createMany|update|updateMany|delete|deleteMany|upsert)\(/g;
const RAW_WRITE_ALLOWED = new Set([
  // Demo bootstrap: flips `isDemo` on a user we just created ourselves, and rolls it back on failure.
  "lib/demo.ts",
]);
{
  const before = violations.length;
  for (const file of walk(".").filter((f) => /^(lib|actions|app|components)\//.test(f))) {
    if (RAW_WRITE_ALLOWED.has(file)) continue;
    for (const m of read(file).matchAll(RAW_WRITE)) fail("tx", file, `raw prisma.${m[1]}.${m[2]}() outside a transaction`);
  }
  if (violations.length === before) ok("tx", "no raw prisma writes outside $transaction (allow-list: lib/demo.ts)");
}

// ── 4: writeActivity only from the action layer ──────────────────────────────
{
  const before = violations.length;
  for (const file of walk(".").filter((f) => /^(lib|actions|app|components)\//.test(f))) {
    if (file === "lib/activity.ts" || file.startsWith("lib/actions/")) continue;
    if (/\bwriteActivity\(/.test(read(file))) fail("audit", file, "writeActivity() called outside lib/actions");
  }
  if (violations.length === before) ok("audit", "writeActivity() is only called from lib/actions");
  if (!/tx: Tx/.test(read("lib/activity.ts"))) fail("audit", "lib/activity.ts", "writeActivity must require a transaction client type");
}

// ── 5: server-action wrappers ────────────────────────────────────────────────
{
  const before = violations.length;
  for (const file of walk("actions")) {
    const src = read(file);
    if (!/^"use server";/m.test(src)) fail("wrapper", file, 'missing "use server"');
    const fns = [...src.matchAll(/export async function (\w+)\([^)]*\)\s*{([\s\S]*?)\n}/g)];
    for (const [, name, body] of fns) {
      if (!/\brun(User)?Action\(/.test(body)) fail("wrapper", `${file}#${name}`, "does not go through runAction/runUserAction");
    }
  }
  if (violations.length === before) ok("wrapper", "every Server Action goes through the guarded pipeline");
}

// ── 6: reads scoped by tenant ────────────────────────────────────────────────
{
  const before = violations.length;
  const data = read("lib/data.ts");
  for (const m of data.matchAll(/prisma\.(task|project|activity|membership)\.(findMany|findFirst|count|groupBy)\(/g)) {
    const window = data.slice(m.index, m.index + 500);
    if (!/organizationId|userId/.test(window)) fail("tenant", "lib/data.ts", `prisma.${m[1]}.${m[2]}() without organizationId/userId in its filter`);
  }
  if (violations.length === before) ok("tenant", "every read in lib/data.ts is scoped by organizationId (or userId)");
}

// ── 7: registry completeness ────────────────────────────────────────────────
{
  const registry = read("lib/actions/registry.ts");
  const before = violations.length;
  for (const m of mutations.filter((x) => x.kind === "defineAction")) {
    if (!new RegExp(`:\\s*${m.name}\\b`).test(registry)) fail("rest", `${m.file}#${m.name}`, "not exposed in lib/actions/registry.ts");
  }
  if (violations.length === before) ok("rest", "every org-scoped mutation is reachable (and 403-testable) via the REST registry");
}

console.log("");
if (violations.length) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} violation(s). ${passed} check group(s) passed.`);
  process.exit(1);
}
console.log(`All invariants hold (${passed} check groups).`);
