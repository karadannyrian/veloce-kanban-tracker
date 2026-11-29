import { beforeEach, describe, expect, it } from "vitest";
import { runAction, type AnyActionDefinition } from "@/lib/actions/define";
import { ACTIONS, findAction, type ActionName } from "@/lib/actions/registry";
import { ROLES, ROLE_RANK, type Role } from "@/lib/constants";
import { HTTP_STATUS } from "@/lib/errors";
import { mockDb } from "./mocks/db";
import { sessionState } from "./mocks/session";

/**
 * Definition-of-Done checks, executed against the real guard pipeline:
 *   - a VIEWER (or MEMBER on admin-only actions) gets FORBIDDEN → HTTP 403, with zero DB writes
 *   - swapping the org in the URL to a tenant you don't belong to → NOT_FOUND → HTTP 404
 *   - no session → UNAUTHENTICATED → HTTP 401
 */

// The RBAC matrix from the product spec, one row per registered action.
const REQUIRED_ROLE: Record<ActionName, Role> = {
  "task.create": "MEMBER",
  "task.update": "MEMBER",
  "task.move": "MEMBER",
  "task.delete": "MEMBER", // + own-tasks-only rule for members, enforced in the handler
  "project.create": "ADMIN",
  "project.update": "ADMIN",
  "project.setArchived": "ADMIN",
  "member.invite": "ADMIN",
  "member.updateRole": "ADMIN",
  "member.remove": "ADMIN",
  "org.update": "ADMIN",
  "org.delete": "ADMIN",
  "demo.reset": "VIEWER",
};

const ALICE = { id: "user_alice", name: "Alice", email: "alice@example.com", isDemo: false };
const ACME = { id: "org_acme", slug: "acme", name: "Acme", isDemo: false };
const DEMO = { id: "org_demo", slug: "acme-demo", name: "Acme Engineering", isDemo: true };
const OTHER = { id: "org_other", slug: "other-tenant", name: "Other", isDemo: false };

function actAs(role: Role | null, orgs = [ACME]) {
  mockDb.reset();
  sessionState.user = role ? ALICE : null;
  if (role) {
    mockDb.memberships = orgs.map((organization, i) => ({
      id: `mem_${i}`,
      userId: ALICE.id,
      role,
      organization,
    }));
  }
}

const names = Object.keys(ACTIONS) as ActionName[];

// runAction's generics can't infer over the union of all actions; every entry satisfies AnyActionDefinition.
const run = (action: AnyActionDefinition, input: unknown) => runAction(action, input);

beforeEach(() => {
  mockDb.reset();
  sessionState.user = null;
});

describe("registry matches the RBAC matrix", () => {
  it("declares the expected minimum role for every action (and no unlisted actions exist)", () => {
    expect(names.slice().sort()).toEqual(Object.keys(REQUIRED_ROLE).sort());
    for (const name of names) expect(ACTIONS[name].minRole).toBe(REQUIRED_ROLE[name]);
  });

  it("findAction ignores prototype keys", () => {
    expect(findAction("__proto__")).toBeUndefined();
    expect(findAction("constructor")).toBeUndefined();
    expect(findAction("task.move")).toBeDefined();
  });
});

describe("role enforcement happens before any DB write", () => {
  for (const role of ROLES) {
    for (const name of names) {
      const required = REQUIRED_ROLE[name];
      const allowed = ROLE_RANK[role] >= ROLE_RANK[required];

      it(`${role} ${allowed ? "passes the guard for" : "is rejected (403) on"} ${name}`, async () => {
        // demo.reset is only valid inside a demo workspace; everything else uses a normal one.
        const org = name === "demo.reset" ? DEMO : ACME;
        actAs(role, [org]);
        // Deliberately minimal/garbage payload: authorization must win over validation.
        const result = await run(ACTIONS[name], { orgSlug: org.slug });

        expect(result.ok).toBe(false);
        if (allowed) {
          if (!result.ok) expect(result.error.code).not.toBe("FORBIDDEN");
          // demo.reset has a valid payload, so it reaches the transaction; the rest fail validation first.
          expect(mockDb.transactionCalls).toBe(name === "demo.reset" ? 1 : 0);
        } else {
          if (!result.ok) {
            expect(result.error.code).toBe("FORBIDDEN");
            expect(HTTP_STATUS[result.error.code]).toBe(403);
          }
          expect(mockDb.transactionCalls).toBe(0);
        }
      });
    }
  }

  it("a VIEWER gets 403, not a validation hint, for a malformed task.move body", async () => {
    actAs("VIEWER");
    const result = await run(ACTIONS["task.move"], { orgSlug: ACME.slug, taskId: 42, toStatus: "NOPE" });
    expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("an ADMIN with a valid payload reaches the transaction (the guard is not over-blocking)", async () => {
    actAs("ADMIN");
    const result = await run(ACTIONS["project.create"], { orgSlug: ACME.slug, name: "Roadmap" });
    expect(mockDb.transactionCalls).toBe(1); // tripwire mock throws → INTERNAL, which is fine here
    expect(result.ok).toBe(false);
  });
});

describe("tenant isolation (IDOR)", () => {
  it("returns NOT_FOUND (404) when the org in the URL is not one the caller belongs to", async () => {
    actAs("ADMIN", [ACME]);
    for (const name of names) {
      const result = await run(ACTIONS[name], { orgSlug: OTHER.slug });
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      if (!result.ok) expect(HTTP_STATUS[result.error.code]).toBe(404);
    }
    expect(mockDb.transactionCalls).toBe(0);
  });

  it("answers identically for 'org exists, you're not in it' and 'org does not exist' (no tenant oracle)", async () => {
    actAs("ADMIN", [ACME]);
    const exists = await run(ACTIONS["task.create"], { orgSlug: OTHER.slug });
    const missing = await run(ACTIONS["task.create"], { orgSlug: "no-such-org" });
    expect(exists).toEqual(missing);
  });

  it("a role in tenant A grants nothing in tenant B", async () => {
    mockDb.reset();
    sessionState.user = ALICE;
    mockDb.memberships = [
      { id: "m1", userId: ALICE.id, role: "ADMIN", organization: ACME },
      { id: "m2", userId: ALICE.id, role: "VIEWER", organization: OTHER },
    ];
    const result = await run(ACTIONS["task.move"], { orgSlug: OTHER.slug });
    expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(mockDb.transactionCalls).toBe(0);
  });
});

describe("authentication", () => {
  it("returns UNAUTHENTICATED (401) with no session, for every action", async () => {
    actAs(null);
    for (const name of names) {
      const result = await run(ACTIONS[name], { orgSlug: ACME.slug });
      expect(result).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
      if (!result.ok) expect(HTTP_STATUS[result.error.code]).toBe(401);
    }
    expect(mockDb.transactionCalls).toBe(0);
  });
});
