import { z } from "zod";
import { ROLES, TASK_STATUSES } from "@/lib/constants";

/**
 * Typed shape of `Activity.metadata` (stored as Postgres JSONB).
 * One Zod schema per action. `writeActivity` validates against these before
 * every insert and the feed re-validates on read, so legacy/corrupt rows
 * degrade gracefully instead of crashing the page.
 */

const taskRef = {
  taskId: z.string(),
  taskTitle: z.string(),
  projectId: z.string(),
  projectName: z.string(),
};

const taskChange = z.object({
  field: z.enum(["title", "description", "priority", "assignee", "dueDate"]),
  from: z.string().nullable(),
  to: z.string().nullable(),
});

export const ACTIVITY_SCHEMAS = {
  CREATE_PROJECT: z.object({ projectId: z.string(), projectName: z.string() }),
  UPDATE_PROJECT: z.object({ projectId: z.string(), from: z.string(), to: z.string() }),
  ARCHIVE_PROJECT: z.object({ projectId: z.string(), projectName: z.string() }),
  UNARCHIVE_PROJECT: z.object({ projectId: z.string(), projectName: z.string() }),
  CREATE_TASK: z.object({ ...taskRef, status: z.enum(TASK_STATUSES) }),
  UPDATE_TASK: z.object({ ...taskRef, changes: z.array(taskChange).min(1) }),
  MOVE_TASK: z.object({ ...taskRef, from: z.enum(TASK_STATUSES), to: z.enum(TASK_STATUSES) }),
  REORDER_TASK: z.object({ ...taskRef, status: z.enum(TASK_STATUSES) }),
  DELETE_TASK: z.object({ ...taskRef }),
  ADD_MEMBER: z.object({ memberUserId: z.string(), memberName: z.string(), role: z.enum(ROLES) }),
  UPDATE_ROLE: z.object({
    memberUserId: z.string(),
    memberName: z.string(),
    from: z.enum(ROLES),
    to: z.enum(ROLES),
  }),
  REMOVE_MEMBER: z.object({ memberUserId: z.string(), memberName: z.string() }),
  CREATE_ORG: z.object({ orgName: z.string() }),
  UPDATE_ORG: z.object({ from: z.string(), to: z.string() }),
  RESET_DEMO: z.object({ taskCount: z.number().int().nonnegative() }),
} as const;

export type ActivityAction = keyof typeof ACTIVITY_SCHEMAS;
export const ACTIVITY_ACTIONS = Object.keys(ACTIVITY_SCHEMAS) as ActivityAction[];

/** Discriminated union: `action` determines the exact `metadata` type. */
export type ActivityPayload = {
  [A in ActivityAction]: { action: A; metadata: z.infer<(typeof ACTIVITY_SCHEMAS)[A]> };
}[ActivityAction];

export function isActivityAction(value: string): value is ActivityAction {
  return Object.hasOwn(ACTIVITY_SCHEMAS, value);
}

/** Safe parse of a stored row. Returns null for unknown actions / malformed metadata. */
export function parseActivity(action: string, metadata: unknown): ActivityPayload | null {
  if (!isActivityAction(action)) return null;
  const schema = ACTIVITY_SCHEMAS[action] as z.ZodType;
  const parsed = schema.safeParse(metadata);
  if (!parsed.success) return null;
  return { action, metadata: parsed.data } as ActivityPayload;
}
