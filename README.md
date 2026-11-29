# Veloce

Multi-tenant project & Kanban tracker, built as an auditable showcase of five things:

1. **Tenant isolation enforced server-side** — no IDOR.
2. **RBAC on every mutation** — one guard, run before any DB write.
3. **Optimistic drag-and-drop** with automatic rollback when the server says no.
4. **Transactional audit log** — each `Activity` row is written in the same `prisma.$transaction()` as its change.
5. **A $0 architecture** (Cloudflare Workers + Neon free tier) that is still production-shaped.

Stack: Next.js 16 (App Router, TS strict) · Better Auth · Prisma 7 + Neon · Tailwind + shadcn/ui · dnd-kit · Zod.

## Quick start

```bash
pnpm install
cp .env.example .env          # fill in the Neon URLs and BETTER_AUTH_SECRET
pnpm db:migrate --name init   # creates prisma/migrations (first run) and applies it
pnpm db:seed                  # optional: seeds the Acme Engineering fixture
pnpm dev
```

Open <http://localhost:3000> and press **Launch Live Demo** (or sign in with email/password).

| Command | What it does |
|---|---|
| `pnpm typecheck` | `prisma generate` + `tsc --noEmit` |
| `pnpm test` | Vitest: RBAC/IDOR guard suite, board logic, fractional index, schemas |
| `pnpm audit` | Static invariant audit (see below) |
| `pnpm db:deploy` | Apply committed migrations (CI / production) |
| `pnpm demo:prune` | Delete stale demo users/orgs |

> **Migrations are not committed in this repo snapshot.** They must be generated against a real database
> (`pnpm db:migrate --name init`) and then committed. Use the **direct** (non-pooled) Neon URL as `DIRECT_URL`.

## Architecture

```
actions/            "use server" wrappers — thin; every one calls runAction / runUserAction
lib/actions/        handlers: defineAction({ name, minRole, schema, handler })
lib/actions/define.ts   the pipeline: session → Zod → requireMembership(minRole) → handler
lib/actions/registry.ts REST mirror: POST /api/orgs/[orgSlug]/actions/[name] (same handlers, same guard)
lib/auth-guard.ts   requireMembership(orgSlug, minRole) · requirePageMembership for RSC pages
lib/activity.ts     writeActivity(tx, …) — requires a transaction client
lib/zod/            action input schemas + per-action Activity metadata schemas (JSONB typed at the app layer)
lib/fractional-index.ts / lib/board.ts   position math + pure optimistic-board logic
lib/seed/acme.ts    the 12-task fixture, shared by first-run seeding, demo launch and demo reset
components/board/   Kanban board, columns, cards, task sheet, filters
```

### Request pipeline (every mutation)

1. Resolve the session (`401 UNAUTHENTICATED`).
2. Look up the `Membership` with `{ userId, organization: { slug } }` — the **only** source of `organizationId`.
   A non-member and a non-existent org are indistinguishable (`404 NOT_FOUND`), so there is no tenant oracle.
3. Assert the role (`403 FORBIDDEN`) **before** validation and before any DB access, so a viewer cannot probe
   schemas and gets a 403 even for malformed bodies.
4. Validate input with Zod (`422 VALIDATION`).
5. Run the handler inside `prisma.$transaction()`; every query is scoped with `organizationId`, and the
   `Activity` row is written in that same transaction.

Results are a typed `ActionResult<T>` (`{ ok: true, data } | { ok: false, error: ActionError }`) — expected failures
never throw across the Server Action boundary.

### Optimistic drag-and-drop

`useOptimistic(tasks, applyMove)` overlays the pending move on the server's `tasks`. When the Server Action settles
React drops the overlay: on success the revalidated props already contain the move; on failure (role, Zod, conflict,
**network**) the card snaps back and a toast explains why. The client only sends *neighbour ids*; the server computes
the fractional position, so a client can't write arbitrary positions. Keyboard: **Space** lifts/drops, **arrows**
move, **Esc** cancels, **Enter** opens details. Touch uses press-and-hold (200 ms) so scrolling still works.

### Design decisions worth knowing

- **Invites add existing users only.** There is no email delivery on a $0 stack, so `invite` requires the person to
  have signed up already (otherwise a clear `NOT_FOUND`). Swap in a token flow if you add a mailer.
- **Role changes use `membershipId`**, never a user id from the client.
- **`deleteOrg` is the one mutation without an Activity row** — it deletes the Activity table rows that would hold it.
  It is marked `AUDIT EXCEPTION` in code, whitelisted *by name* in the audit script, and logged to the platform log.
- **Demo isolation:** each "Launch Live Demo" gets its own demo user + org (`isDemo=true`), so visitors can't see or
  break each other's sandboxes. Reset is `isDemo`-gated server-side (real workspaces get 403) and open to every role.
- **Pages guard themselves.** Layouts don't re-run on client navigation, so each page calls `requirePageMembership`;
  there is intentionally no reliance on a layout or proxy as the security boundary.
- **Fonts:** system font stack (no external font fetch at build time).

## Verifying the Definition of Done

| Check | How |
|---|---|
| Viewer gets 403 on any mutation | `tests/rbac-guard.test.ts` runs every registered action as each role and asserts `FORBIDDEN` + zero DB transactions. By hand: `curl -X POST -b cookies.txt -d '{"projectId":"…","title":"x"}' https://<host>/api/orgs/<slug>/actions/task.create` as a viewer → `403`. |
| Other org's id → 404 | Same suite ("tenant isolation"); pages look projects up with the caller's `organizationId`, so a foreign project id → `notFound()`. |
| Every Activity row is in its mutation's transaction | `pnpm audit` (checks 2–4) — `grep -rn '\$transaction' lib/actions` works too. |
| Offline drag snaps back with a toast | `catch` branch in `components/board/board.tsx#commit`; try DevTools → Network → Offline. |
| Filters survive refresh | `?q=&priority=&assignee=` are parsed on the server (`parseBoardFilters`) and drive the query. |
| Reset restores the exact fixture | Reset runs `seedAcme` inside one transaction (wipe + reseed); it reports `taskCount`. |
| Keyboard reorder | See *Optimistic drag-and-drop*; announcements use task titles and column names. |
| Lighthouse a11y ≥ 95 | **Not measured here** — run Lighthouse on `/<org>/projects/<id>` after deploying. |

`pnpm audit` enforces: every mutation has `minRole` + Zod `schema` + `$transaction` + Activity write; no raw
`prisma.*` writes outside a transaction; `writeActivity` only from the action layer; every Server Action goes
through `runAction`; every read in `lib/data.ts` is tenant-scoped; every mutation is in the REST registry.

## $0 deployment (Cloudflare Workers + Neon)

1. **Neon** — create a free project. Copy the **pooled** string (`…-pooler…`) → `DATABASE_URL`, and the **direct**
   string → `DIRECT_URL`. Run `pnpm db:deploy` (and optionally `pnpm db:seed`) from your machine with `DIRECT_URL` set.
2. **GitHub OAuth (optional)** — create an OAuth app; callback `https://<your-worker>/api/auth/callback/github`.
   Without the env vars the GitHub button hides itself.
3. **Secrets**
   ```bash
   pnpm dlx wrangler login
   pnpm dlx wrangler secret put DATABASE_URL
   pnpm dlx wrangler secret put BETTER_AUTH_SECRET     # openssl rand -base64 32
   pnpm dlx wrangler secret put BETTER_AUTH_URL        # https://<your-worker>.workers.dev
   pnpm dlx wrangler secret put GITHUB_CLIENT_ID       # optional
   pnpm dlx wrangler secret put GITHUB_CLIENT_SECRET   # optional
   ```
   Set `NEXT_PUBLIC_APP_URL` in `.env` before building (it is inlined at build time).
4. **Deploy** — `pnpm cf:deploy` (`cf:preview` runs it locally first).

Runtime connects through `@neondatabase/serverless` + the Prisma Neon adapter (HTTP/WebSocket — no TCP, which Workers
lack). Free-tier notes: Workers 100k requests/day; Neon free projects auto-suspend, so the first request after idle
takes a second or two. Run `pnpm demo:prune` (or schedule it with a Cron Trigger) to keep abandoned demo data small.

**Render alternative:** build `pnpm build`, start `pnpm start`, same env vars, Node 22. Render's free tier sleeps
after inactivity.

## Status of this snapshot (read this)

Written without network access, so the following have **not** been run here: `pnpm install`, `prisma generate`,
`prisma migrate dev`, `tsc --noEmit` / `next build`, the shadcn CLI (primitives in `components/ui` are hand-written
in shadcn's style), Lighthouse, and a browser pass over the UI. What *was* run: `pnpm audit` (passes) and the 88 test
cases in `tests/`, executed under a Node harness with vitest/React shims (the harness mapped `zod` to its v4 build).
Expect to fix a few type nits on the first real `pnpm typecheck`.
