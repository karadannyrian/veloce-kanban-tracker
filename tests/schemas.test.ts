import { describe, expect, it } from "vitest";
import { can, canDeleteTask, hasRole } from "@/lib/permissions";
import { formatRelative } from "@/lib/format";
import { safeRedirectPath } from "@/lib/utils";
import { ACTIVITY_SCHEMAS, parseActivity } from "@/lib/zod/activity";
import { createTaskSchema, inviteMemberSchema, moveTaskSchema, parseBoardFilters, updateTaskSchema } from "@/lib/zod/schemas";

describe("RBAC helpers (spec matrix)", () => {
  it("ranks roles", () => {
    expect(hasRole("ADMIN", "MEMBER")).toBe(true);
    expect(hasRole("MEMBER", "ADMIN")).toBe(false);
    expect(hasRole("VIEWER", "VIEWER")).toBe(true);
  });

  it("matches the capability table", () => {
    const table = {
      "task:write": [true, true, false],
      "project:write": [true, false, false],
      "member:manage": [true, false, false],
      "org:manage": [true, false, false],
      view: [true, true, true],
      "demo:reset": [true, true, true],
    } as const;
    for (const [capability, [admin, member, viewer]] of Object.entries(table)) {
      const cap = capability as keyof typeof table;
      expect(can("ADMIN", cap)).toBe(admin);
      expect(can("MEMBER", cap)).toBe(member);
      expect(can("VIEWER", cap)).toBe(viewer);
    }
  });

  it("lets members delete only their own tasks", () => {
    expect(canDeleteTask("ADMIN", { createdById: "x" }, "me")).toBe(true);
    expect(canDeleteTask("MEMBER", { createdById: "me" }, "me")).toBe(true);
    expect(canDeleteTask("MEMBER", { createdById: "x" }, "me")).toBe(false);
    expect(canDeleteTask("VIEWER", { createdById: "me" }, "me")).toBe(false);
  });
});

describe("action input schemas", () => {
  it("requires a trimmed, non-empty title and applies defaults", () => {
    expect(createTaskSchema.safeParse({ orgSlug: "acme", projectId: "p", title: "   " }).success).toBe(false);
    const ok = createTaskSchema.parse({ orgSlug: "acme", projectId: "p", title: "  Ship it " });
    expect(ok.title).toBe("Ship it");
    expect(ok.status).toBe("TODO");
    expect(ok.priority).toBe("MEDIUM");
  });

  it("rejects malformed slugs, dates and enum values", () => {
    expect(createTaskSchema.safeParse({ orgSlug: "Not A Slug", projectId: "p", title: "x" }).success).toBe(false);
    expect(createTaskSchema.safeParse({ orgSlug: "acme", projectId: "p", title: "x", dueDate: "tomorrow" }).success).toBe(false);
    expect(createTaskSchema.safeParse({ orgSlug: "acme", projectId: "p", title: "x", priority: "SEVERE" }).success).toBe(false);
  });

  it("refuses an empty task patch", () => {
    expect(updateTaskSchema.safeParse({ orgSlug: "acme", taskId: "t" }).success).toBe(false);
    expect(updateTaskSchema.safeParse({ orgSlug: "acme", taskId: "t", assigneeId: null }).success).toBe(true);
  });

  it("move payload carries neighbour ids only — a client cannot inject a raw position", () => {
    const parsed = moveTaskSchema.parse({ orgSlug: "acme", projectId: "p", taskId: "t", toStatus: "DONE", position: 0.5 });
    expect("position" in parsed).toBe(false);
    expect(moveTaskSchema.safeParse({ orgSlug: "acme", projectId: "p", taskId: "t", toStatus: "DONE", prevId: "t" }).success).toBe(false);
  });

  it("invites only MEMBER or VIEWER (never ADMIN) and normalizes email", () => {
    expect(inviteMemberSchema.safeParse({ orgSlug: "acme", email: "a@b.co", role: "ADMIN" }).success).toBe(false);
    expect(inviteMemberSchema.parse({ orgSlug: "acme", email: " Sara@Example.COM ", role: "MEMBER" }).email).toBe("sara@example.com");
  });
});

describe("URL-synced board filters", () => {
  it("parses valid filters", () => {
    expect(parseBoardFilters({ q: " auth ", priority: "URGENT", assignee: "user_123" })).toEqual({
      q: "auth",
      priority: "URGENT",
      assignee: "user_123",
    });
  });

  it("drops invalid or hostile values and takes the first of repeated params", () => {
    expect(parseBoardFilters({ priority: "NOPE", q: "", assignee: ["a", "b"] })).toEqual({ assignee: "a" });
    expect(parseBoardFilters({ q: "x".repeat(101) })).toEqual({});
    expect(parseBoardFilters({})).toEqual({});
  });
});

describe("activity metadata schemas", () => {
  it("parses a well-formed MOVE_TASK row", () => {
    const parsed = parseActivity("MOVE_TASK", {
      taskId: "t",
      taskTitle: "Fix auth redirect",
      projectId: "p",
      projectName: "Core",
      from: "TODO",
      to: "IN_PROGRESS",
    });
    expect(parsed?.action).toBe("MOVE_TASK");
  });

  it("degrades to null for unknown actions or malformed metadata instead of throwing", () => {
    expect(parseActivity("SOMETHING_NEW", {})).toBeNull();
    expect(parseActivity("MOVE_TASK", { taskId: 1 })).toBeNull();
    expect(parseActivity("MOVE_TASK", null)).toBeNull();
  });

  it("covers every action the product spec names", () => {
    for (const action of ["CREATE_TASK", "MOVE_TASK", "DELETE_TASK", "CREATE_PROJECT", "UPDATE_ROLE"]) {
      expect(Object.keys(ACTIVITY_SCHEMAS)).toContain(action);
    }
  });
});

describe("helpers", () => {
  it("formats relative time like the spec example", () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    expect(formatRelative(new Date(now - 4 * 60_000), now)).toBe("4 minutes ago");
    expect(formatRelative(new Date(now - 10_000), now)).toBe("just now");
    expect(formatRelative(new Date(now - 26 * 3_600_000), now)).toBe("yesterday");
  });

  it("blocks open redirects in ?next=", () => {
    expect(safeRedirectPath("/acme/members")).toBe("/acme/members");
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null, undefined]) {
      expect(safeRedirectPath(bad as string | null | undefined, "/")).toBe("/");
    }
  });
});
