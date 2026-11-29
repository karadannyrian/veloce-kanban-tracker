// Client-safe constants. Deliberately does NOT import the Prisma client so it
// can be used from Client Components and Zod schemas without bundling the DB.
// The literal unions are structurally identical to the Prisma enums.

export const ROLES = ["ADMIN", "MEMBER", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const ROLE_RANK: Record<Role, number> = { VIEWER: 0, MEMBER: 1, ADMIN: 2 };

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  MEMBER: "Member",
  VIEWER: "Viewer",
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  DONE: "Done",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

/** Gap between consecutive fractional positions when (re)numbering a column. */
export const POSITION_STEP = 1000;

/** Top-level routes that an organization slug must never shadow. */
export const RESERVED_SLUGS = new Set([
  "api",
  "sign-in",
  "sign-up",
  "new-workspace",
  "settings",
  "_next",
  "demo",
  "admin",
  "static",
  "favicon.ico",
]);

export const ACTIVITY_PAGE_SIZE = 20;
