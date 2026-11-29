import { buildActivityData, type WriteActivityArgs } from "@/lib/activity";
import { POSITION_STEP, type Role, type TaskPriority, type TaskStatus } from "@/lib/constants";
import type { Tx } from "@/lib/db";

/**
 * The "Acme Engineering" demo fixture.
 *
 * `seedAcme` is the single code path for BOTH first-run seeding (prisma/seed.ts)
 * and the "Reset Demo Data" flow (lib/actions/demo.ts). It is idempotent:
 * it wipes the org's content and rebuilds it, so running it N times yields the
 * exact same 12-task fixture.
 */

export const DEMO_ORG_NAME = "Acme Engineering";
export const CANONICAL_DEMO_SLUG = "acme-engineering";
export const DEMO_EMAIL_DOMAIN = "demo.veloce.example";

const MINUTE = 1;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type MockKey = "vermilia" | "aksel" | "gallant";
type PersonKey = MockKey | "visitor";

export const MOCK_MEMBERS: ReadonlyArray<{ key: MockKey; name: string; email: string; role: Role }> = [
  { key: "vermilia", name: "Vermilia Grimhollow", email: `vermilia.grimhollow@${DEMO_EMAIL_DOMAIN}`, role: "ADMIN" },
  { key: "aksel", name: "Aksel Blackthorn", email: `aksel.blackthorn@${DEMO_EMAIL_DOMAIN}`, role: "MEMBER" },
  { key: "gallant", name: "Gallant Eveningfall", email: `gallant.eveningfall@${DEMO_EMAIL_DOMAIN}`, role: "VIEWER" },
];

type ProjectKey = "core" | "mobile";

const PROJECTS: ReadonlyArray<{ key: ProjectKey; name: string; createdMinAgo: number }> = [
  { key: "core", name: "Core Platform v2", createdMinAgo: 14 * DAY },
  { key: "mobile", name: "Mobile App Launch", createdMinAgo: 9 * DAY },
];

interface TaskFixture {
  project: ProjectKey;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: PersonKey;
  dueInDays: number;
  createdBy: PersonKey;
  createdMinAgo: number;
  /** Column transitions after creation (always starting from TODO). */
  moves: ReadonlyArray<{ to: TaskStatus; minAgo: number; by: PersonKey }>;
}

export const TASK_FIXTURES: ReadonlyArray<TaskFixture> = [
  // ── Core Platform v2 ────────────────────────────────────────────────────
  {
    project: "core",
    title: "Design rate limiting for the public API",
    description:
      "## Goal\nProtect the public API from bursty clients without hurting legitimate integrations.\n\n- Token bucket per API key, sliding window per IP\n- Return `429` with a `Retry-After` header\n- Expose limits in the dashboard\n\n**Open question:** do we rate-limit by org or by key?",
    status: "TODO",
    priority: "HIGH",
    assignee: "aksel",
    dueInDays: 6,
    createdBy: "vermilia",
    createdMinAgo: 5 * DAY,
    moves: [],
  },
  {
    project: "core",
    title: "Migrate legacy cron jobs to queue workers",
    description:
      "Cron on the old VM is a single point of failure.\n\n1. Inventory the 14 existing jobs\n2. Port idempotent ones first\n3. Add dead-letter alerting\n\nSee the runbook for the retry policy.",
    status: "TODO",
    priority: "MEDIUM",
    assignee: "vermilia",
    dueInDays: 14,
    createdBy: "aksel",
    createdMinAgo: 4 * DAY,
    moves: [],
  },
  {
    project: "core",
    title: "Fix auth redirect loop after session expiry",
    description:
      "Users with an expired session bounce between `/sign-in` and `/dashboard`.\n\n**Repro**\n1. Sign in, wait for the cookie to expire\n2. Open any deep link\n\n```ts\n// suspected: next param is re-encoded on every hop\nconst next = encodeURIComponent(location.pathname);\n```",
    status: "IN_PROGRESS",
    priority: "URGENT",
    assignee: "vermilia",
    dueInDays: 1,
    createdBy: "aksel",
    createdMinAgo: 3 * DAY,
    moves: [{ to: "IN_PROGRESS", minAgo: 4 * MINUTE, by: "vermilia" }],
  },
  {
    project: "core",
    title: "Add composite index to the orders query path",
    description:
      "p95 on `/orders` regressed to 900 ms.\n\n- Add `(customer_id, status, created_at)`\n- Verify with `EXPLAIN (ANALYZE, BUFFERS)`\n- Ship behind a concurrent index build",
    status: "IN_PROGRESS",
    priority: "HIGH",
    assignee: "aksel",
    dueInDays: 3,
    createdBy: "vermilia",
    createdMinAgo: 6 * DAY,
    moves: [{ to: "IN_PROGRESS", minAgo: 26 * HOUR, by: "aksel" }],
  },
  {
    project: "core",
    title: "Introduce OpenTelemetry tracing for API routes",
    description:
      "Wire up the OTel SDK and export to the collector.\n\n- [x] Auto-instrument HTTP + Postgres\n- [x] Propagate trace ids into logs\n- [ ] Sampling policy review\n\nReview focus: cardinality of span attributes.",
    status: "IN_REVIEW",
    priority: "MEDIUM",
    assignee: "vermilia",
    dueInDays: 4,
    createdBy: "vermilia",
    createdMinAgo: 8 * DAY,
    moves: [
      { to: "IN_PROGRESS", minAgo: 5 * DAY, by: "vermilia" },
      { to: "IN_REVIEW", minAgo: 2 * HOUR, by: "vermilia" },
    ],
  },
  {
    project: "core",
    title: "Upgrade Postgres 15 → 16 on staging",
    description:
      "Rehearse the upgrade before touching production.\n\n- `pg_upgrade --check` is clean\n- Extensions verified\n- Rollback plan documented\n\n> Production window is booked for next sprint.",
    status: "DONE",
    priority: "HIGH",
    assignee: "aksel",
    dueInDays: -2,
    createdBy: "vermilia",
    createdMinAgo: 12 * DAY,
    moves: [
      { to: "IN_PROGRESS", minAgo: 9 * DAY, by: "aksel" },
      { to: "IN_REVIEW", minAgo: 5 * DAY, by: "aksel" },
      { to: "DONE", minAgo: 3 * DAY, by: "vermilia" },
    ],
  },
  {
    project: "core",
    title: "Provision preview environments per pull request",
    description:
      "Every PR gets an isolated URL with a seeded database branch.\n\n- Neon branch per PR\n- Torn down on merge/close\n- Link posted as a PR comment",
    status: "DONE",
    priority: "MEDIUM",
    assignee: "vermilia",
    dueInDays: -5,
    createdBy: "vermilia",
    createdMinAgo: 13 * DAY,
    moves: [
      { to: "IN_PROGRESS", minAgo: 11 * DAY, by: "vermilia" },
      { to: "DONE", minAgo: 6 * DAY, by: "vermilia" },
    ],
  },

  // ── Mobile App Launch ───────────────────────────────────────────────────
  {
    project: "mobile",
    title: "Prepare App Store screenshots and metadata",
    description:
      "Marketing needs final assets for both stores.\n\n- 6.7\" and 5.5\" iPhone sets\n- Play Store feature graphic\n- Short + long description, keywords\n\n**Owner:** product marketing.",
    status: "TODO",
    priority: "LOW",
    assignee: "gallant",
    dueInDays: 10,
    createdBy: "vermilia",
    createdMinAgo: 2 * DAY,
    moves: [],
  },
  {
    project: "mobile",
    title: "Implement push notification opt-in flow",
    description:
      "Ask for permission **after** the user sees value, not on first launch.\n\n1. Soft-prompt explainer screen\n2. System prompt on first assigned task\n3. Settings deep link if denied\n\nTrack opt-in rate as `push_opt_in`.",
    status: "IN_PROGRESS",
    priority: "HIGH",
    assignee: "visitor",
    dueInDays: 2,
    createdBy: "vermilia",
    createdMinAgo: 4 * DAY,
    moves: [{ to: "IN_PROGRESS", minAgo: 18 * HOUR, by: "visitor" }],
  },
  {
    project: "mobile",
    title: "Offline cache for the task list",
    description:
      "Boards should open instantly on a flaky connection.\n\n- Persist last-seen tasks in SQLite\n- Reconcile on reconnect (last-write-wins per field)\n- Show a subtle *offline* banner",
    status: "IN_REVIEW",
    priority: "MEDIUM",
    assignee: "aksel",
    dueInDays: 5,
    createdBy: "aksel",
    createdMinAgo: 7 * DAY,
    moves: [
      { to: "IN_PROGRESS", minAgo: 6 * DAY, by: "aksel" },
      { to: "IN_REVIEW", minAgo: 20 * HOUR, by: "aksel" },
    ],
  },
  {
    project: "mobile",
    title: "Accessibility audit: VoiceOver and TalkBack",
    description:
      "Walk every core flow with a screen reader.\n\n- Labels on all icon-only buttons\n- Focus order on the board screen\n- Dynamic type up to 200%\n\nFile findings as sub-tasks.",
    status: "IN_REVIEW",
    priority: "HIGH",
    assignee: "vermilia",
    dueInDays: 7,
    createdBy: "vermilia",
    createdMinAgo: 6 * DAY,
    moves: [
      { to: "IN_PROGRESS", minAgo: 4 * DAY, by: "vermilia" },
      { to: "IN_REVIEW", minAgo: 7 * HOUR, by: "vermilia" },
    ],
  },
  {
    project: "mobile",
    title: "Integrate crash reporting",
    description:
      "Ship with crash reporting enabled on both platforms.\n\n- Upload dSYMs / mapping files in CI\n- Scrub PII from breadcrumbs\n- Alert on crash-free sessions < 99.5%",
    status: "DONE",
    priority: "MEDIUM",
    assignee: "visitor",
    dueInDays: -1,
    createdBy: "aksel",
    createdMinAgo: 8 * DAY,
    moves: [
      { to: "IN_PROGRESS", minAgo: 7 * DAY, by: "visitor" },
      { to: "DONE", minAgo: 2 * DAY, by: "visitor" },
    ],
  },
];

export const ACME_TASK_COUNT = TASK_FIXTURES.length;

export interface SeedAcmeOptions {
  organization: { slug: string };
  /** The human visitor: attached to the org and assigned a few tasks. */
  visitor: { id: string; name: string; role: Role };
  /** Adds a RESET_DEMO audit row (used by the reset flow, not first-run seeding). */
  resetBy?: { actorId: string };
  now?: Date;
}

export interface SeedAcmeResult {
  organizationId: string;
  taskCount: number;
}

const newId = () => crypto.randomUUID();

/** Must be called inside `prisma.$transaction()` — it performs many dependent writes. */
export async function seedAcme(tx: Tx, options: SeedAcmeOptions): Promise<SeedAcmeResult> {
  const now = options.now ?? new Date();
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const { visitor } = options;

  // 1 ── mock team members (shared across demo orgs; they never have credentials)
  const ids = {} as Record<PersonKey, string>;
  const names = {} as Record<PersonKey, string>;
  for (const mock of MOCK_MEMBERS) {
    const user = await tx.user.upsert({
      where: { email: mock.email },
      update: { name: mock.name, isDemo: true },
      create: { email: mock.email, name: mock.name, isDemo: true, emailVerified: true },
      select: { id: true },
    });
    ids[mock.key] = user.id;
    names[mock.key] = mock.name;
  }
  ids.visitor = visitor.id;
  names.visitor = visitor.name;

  // 2 ── organization (refuse to ever wipe a real, non-demo workspace)
  const existing = await tx.organization.findUnique({
    where: { slug: options.organization.slug },
    select: { id: true, isDemo: true },
  });
  if (existing && !existing.isDemo) {
    throw new Error(`Refusing to seed over non-demo organization "${options.organization.slug}".`);
  }
  const organization = existing
    ? await tx.organization.update({
        where: { id: existing.id },
        data: { name: DEMO_ORG_NAME },
        select: { id: true },
      })
    : await tx.organization.create({
        data: { slug: options.organization.slug, name: DEMO_ORG_NAME, isDemo: true },
        select: { id: true },
      });
  const organizationId = organization.id;

  // 3 ── wipe (children first; keep the visitor's own membership & role untouched)
  await tx.task.deleteMany({ where: { organizationId } });
  await tx.project.deleteMany({ where: { organizationId } });
  await tx.activity.deleteMany({ where: { organizationId } });
  await tx.membership.deleteMany({ where: { organizationId, userId: { not: visitor.id } } });

  // 4 ── memberships
  await tx.membership.createMany({
    data: MOCK_MEMBERS.map((m) => ({ userId: ids[m.key], organizationId, role: m.role })),
  });
  const visitorMembership = await tx.membership.upsert({
    where: { userId_organizationId: { userId: visitor.id, organizationId } },
    update: {},
    create: { userId: visitor.id, organizationId, role: visitor.role },
    select: { role: true },
  });

  // 5 ── projects
  const projectIds = {} as Record<ProjectKey, string>;
  for (const p of PROJECTS) projectIds[p.key] = newId();
  await tx.project.createMany({
    data: PROJECTS.map((p) => ({
      id: projectIds[p.key],
      organizationId,
      name: p.name,
      createdAt: ago(p.createdMinAgo),
    })),
  });

  // 6 ── tasks (positions are STEP-spaced per project+status column, in fixture order)
  const columnCounters = new Map<string, number>();
  const taskRows = TASK_FIXTURES.map((fixture) => {
    const column = `${fixture.project}:${fixture.status}`;
    const index = (columnCounters.get(column) ?? 0) + 1;
    columnCounters.set(column, index);
    const lastMove = fixture.moves[fixture.moves.length - 1];
    return {
      fixture,
      row: {
        id: newId(),
        projectId: projectIds[fixture.project],
        organizationId,
        title: fixture.title,
        description: fixture.description,
        status: fixture.status,
        priority: fixture.priority,
        position: index * POSITION_STEP,
        assigneeId: ids[fixture.assignee],
        dueDate: new Date(todayUtc + fixture.dueInDays * 86_400_000),
        createdById: ids[fixture.createdBy],
        createdAt: ago(fixture.createdMinAgo),
        updatedAt: ago(lastMove ? lastMove.minAgo : fixture.createdMinAgo),
      },
    };
  });
  await tx.task.createMany({ data: taskRows.map((t) => t.row) });

  // 7 ── pre-seeded activity history (same shapes the live mutations write)
  const activity: WriteActivityArgs[] = [];
  const push = (args: WriteActivityArgs) => activity.push(args);
  const actor = (key: PersonKey) => ids[key];

  for (const p of PROJECTS) {
    push({
      organizationId,
      actorId: actor("vermilia"),
      action: "CREATE_PROJECT",
      metadata: { projectId: projectIds[p.key], projectName: p.name },
      createdAt: ago(p.createdMinAgo),
    });
  }

  push({ organizationId, actorId: actor("vermilia"), action: "ADD_MEMBER", createdAt: ago(14 * DAY),
    metadata: { memberUserId: ids.aksel, memberName: names.aksel, role: "VIEWER" } });
  push({ organizationId, actorId: actor("vermilia"), action: "ADD_MEMBER", createdAt: ago(13 * DAY),
    metadata: { memberUserId: ids.gallant, memberName: names.gallant, role: "MEMBER" } });
  push({ organizationId, actorId: actor("vermilia"), action: "UPDATE_ROLE", createdAt: ago(12 * DAY),
    metadata: { memberUserId: ids.aksel, memberName: names.aksel, from: "VIEWER", to: "MEMBER" } });
  push({ organizationId, actorId: actor("vermilia"), action: "UPDATE_ROLE", createdAt: ago(6 * DAY),
    metadata: { memberUserId: ids.gallant, memberName: names.gallant, from: "MEMBER", to: "VIEWER" } });
  push({ organizationId, actorId: actor("vermilia"), action: "ADD_MEMBER", createdAt: ago(2 * DAY),
    metadata: { memberUserId: visitor.id, memberName: visitor.name, role: visitorMembership.role } });

  for (const { fixture, row } of taskRows) {
    const project = PROJECTS.find((p) => p.key === fixture.project);
    const ref = {
      taskId: row.id,
      taskTitle: fixture.title,
      projectId: row.projectId,
      projectName: project?.name ?? "",
    };
    push({
      organizationId,
      actorId: actor(fixture.createdBy),
      action: "CREATE_TASK",
      metadata: { ...ref, status: "TODO" },
      createdAt: ago(fixture.createdMinAgo),
    });
    let from: TaskStatus = "TODO";
    for (const move of fixture.moves) {
      push({
        organizationId,
        actorId: actor(move.by),
        action: "MOVE_TASK",
        metadata: { ...ref, from, to: move.to },
        createdAt: ago(move.minAgo),
      });
      from = move.to;
    }
  }

  if (options.resetBy) {
    push({
      organizationId,
      actorId: options.resetBy.actorId,
      action: "RESET_DEMO",
      metadata: { taskCount: ACME_TASK_COUNT },
      createdAt: now,
    });
  }

  await tx.activity.createMany({ data: activity.map(buildActivityData) });

  return { organizationId, taskCount: ACME_TASK_COUNT };
}