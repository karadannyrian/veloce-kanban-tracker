# Veloce

A multi-tenant project & Kanban tracker built to show five things:

1. **Tenant isolation enforced on the server** (no IDOR).
2. **Role-based access control on every mutation** (Admin / Member / Viewer).
3. **Optimistic drag-and-drop** that rolls back if the server rejects the move.
4. **Transactional audit log**: each `Activity` row is written in the same `prisma.$transaction()` as its change.
5. **A $0 architecture** (Neon + Vercel or Cloudflare) that is still production-shaped.

**Stack:** Next.js 16 (App Router, strict TS) · Better Auth · Prisma 7 + Neon Postgres · Tailwind + shadcn/ui · dnd-kit · Zod

## Run locally

```bash
pnpm install
cp .env.example .env            # then fill it in (see below)
pnpm db:migrate --name init     # creates tables + prisma/migrations (commit that folder)
pnpm dev                        # http://localhost:3000 → "Launch Live Demo"
```

### Environment variables

| Variable | Where to get it |
|---|---|
| `DATABASE_URL` | Neon dashboard → **Connect** → pooled string (host contains `-pooler`) |
| `DIRECT_URL` | Same screen, pooling off. Used for migrations only |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | App's public URL (`http://localhost:3000` locally) |
| `SMTP_USER` / `SMTP_PASS` or `RESEND_API_KEY` | Optional. Turns on email verification and password reset (see below) |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional. The GitHub button hides itself if unset |

### Scripts

| Command | Purpose |
|---|---|
| `pnpm typecheck` | Prisma generate + `tsc --noEmit` (run before every push) |
| `pnpm test` | Guard/RBAC/IDOR suite, board logic, fractional index, schemas |
| `pnpm run audit` | Static invariant checks (use `run`: plain `pnpm audit` is pnpm's own command) |
| `pnpm db:deploy` | Apply committed migrations (production) |
| `pnpm db:seed` | Seed the Acme Engineering fixture |
| `pnpm demo:prune` | Delete abandoned demo users/orgs |

## Deploy

Do this first, for either host:

1. **Database:** create a free project at [neon.tech](https://neon.tech) and copy both connection strings.
2. **Migrate** from your machine, with `DIRECT_URL` set in `.env`:
   ```bash
   pnpm db:deploy
   ```
   (Commit `prisma/migrations/` first; `db:deploy` only applies committed migrations.)
3. **Push the repo to GitHub.** Never commit `.env`.
4. Run `pnpm typecheck` locally. Vercel and Cloudflare run the same check and fail the build on any error.

> GitHub Pages is not an option: the app needs a server for Server Actions, auth sessions and database access.

### Option A: Vercel (easiest)

1. At [vercel.com](https://vercel.com) choose **Add New → Project** and import the repo. Keep the Next.js defaults.
2. Add environment variables:
   `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`,
   `BETTER_AUTH_URL` = `https://<project>.vercel.app`.
3. **Deploy.** If the real domain differs from what you entered, fix `BETTER_AUTH_URL` and **Redeploy**.
4. Optional GitHub login: set the OAuth app's callback to `https://<project>.vercel.app/api/auth/callback/github`,
   add `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`, redeploy.

Every push to `main` redeploys automatically.

### Option B: Cloudflare Workers (OpenNext)

Use Linux/macOS/WSL; the adapter is unreliable on native Windows.

1. `pnpm dlx wrangler login`
2. `pnpm cf:deploy` (use `pnpm cf:preview` to try it locally first).
3. Add secrets (each command prompts for the value):
   ```bash
   pnpm dlx wrangler secret put DATABASE_URL          # pooled string
   pnpm dlx wrangler secret put BETTER_AUTH_SECRET
   pnpm dlx wrangler secret put BETTER_AUTH_URL       # https://veloce.<sub>.workers.dev
   pnpm dlx wrangler secret put GITHUB_CLIENT_ID      # optional
   pnpm dlx wrangler secret put GITHUB_CLIENT_SECRET  # optional
   ```
4. Once you know the real address, make sure `BETTER_AUTH_URL` matches it exactly.

Alternative: in the Cloudflare dashboard (**Workers & Pages → Import a repository**) use build command
`pnpm install && pnpm opennextjs-cloudflare build` and deploy command `pnpm wrangler deploy`, with the same
variables and secrets.

### Email and abuse protection

- **Email (optional), no domain needed: Gmail.** Turn on 2-Step Verification for a Gmail account, create an app
  password at <https://myaccount.google.com/apppasswords>, then set `SMTP_USER` (your address) and `SMTP_PASS`
  (the 16 characters) and redeploy. Mail is sent from that address, up to about 500 a day. Vercel only: Cloudflare
  Workers can't open SMTP connections. Run `pnpm install` first (adds `nodemailer`).
- **Email via Resend instead.** Set `RESEND_API_KEY` (and `EMAIL_FROM` on a domain you verified in Resend; the test
  sender only reaches your own account email). Works on both hosts. If both providers are set, SMTP is used.
- With neither configured the app runs as before: no verification, no password reset. Once email is on, sign-ups
  must confirm their address and the sign-in page gains **Forgot password?**.
- **Rate limits** (stored in Postgres, so they hold across serverless instances): sign-up 5/hour, sign-in 8/min,
  reset and verification emails 5/hour, demo launch 5/hour, all per IP. Emails are also capped per address (3 an hour
  per kind) and per day (`EMAIL_DAILY_LIMIT`, default 400 on Gmail), so one address can't be bombed and quotas can't be drained.
  Demo users are exempt from verification and never receive mail. After pulling these changes run `pnpm db:migrate --name email-and-rate-limit`, commit
  `prisma/migrations/`, then `pnpm db:deploy`.

### After deploying

- Open the URL and click **Launch Live Demo**.
- Sign-in or demo errors about origin/redirect almost always mean `BETTER_AUTH_URL` doesn't exactly match the
  address in the browser (check `https` and trailing slashes).
- Neon's free tier suspends when idle, so the first request after a pause can take a couple of seconds.
- Run Lighthouse on a board page to measure accessibility.

## How it works

```
actions/              "use server" wrappers; each calls runAction / runUserAction
lib/actions/          handlers: defineAction({ name, minRole, schema, handler })
lib/auth-guard.ts     requireMembership(orgSlug, minRole), requirePageMembership for pages
lib/activity.ts       writeActivity(tx, …) requires a transaction client
lib/zod/              input schemas + per-action Activity metadata schemas
lib/board.ts          pure optimistic-board + drag logic
lib/seed/acme.ts      the 12-task fixture (first-run seed, demo launch, demo reset)
components/board/     board, columns, cards, task sheet, filters
app/api/orgs/[orgSlug]/actions/[name]   REST mirror of every mutation (curl-able)
```

**Every mutation:** session (401) → membership looked up by `userId` + org slug (404 if not a member, same answer
as a non-existent org) → role check (403) *before* validation or any DB access → Zod (422) → handler inside
`$transaction`, queries scoped by `organizationId`, `Activity` row written in that transaction.

**Drag-and-drop:** `useOptimistic` overlays the pending move on server data. When the Server Action settles the
overlay is dropped: success → revalidated data already contains the move; failure (role, validation, conflict,
offline) → the card snaps back with a toast. The client sends only neighbour ids; the server computes the
fractional position. Keyboard: Space lifts/drops, arrows move, Esc cancels, Enter opens details.

**Choices worth knowing**
- *Invites add existing users only* (no mailer on a $0 stack); unknown emails get a clear "ask them to sign up first".
- *Each demo visitor gets a private demo user and org*, so sandboxes can't affect each other. Reset is gated on
  `isDemo` server-side.
- *`deleteOrg` is the one mutation without an Activity row* (its activity rows are deleted with the org). It is
  marked `AUDIT EXCEPTION` in code and listed by the audit script.
- *Pages check access themselves*; layouts are not relied on as a security boundary.

## Verifying the invariants

| Claim | Check |
|---|---|
| Viewers get 403 on any mutation | `pnpm test` runs every action as each role. By hand: `POST /api/orgs/<slug>/actions/task.create` as a viewer → 403 |
| Another org's ids return 404 | Same suite; pages look projects up with the caller's `organizationId` |
| Activity written in the mutation's transaction | `pnpm run audit` |
| Offline drag snaps back with a toast | DevTools → Network → Offline, then drag |
| Filters survive refresh | `?priority=URGENT&assignee=<id>` is parsed on the server |
| Lighthouse a11y ≥ 95 | Not yet measured; run it on a live board page |
