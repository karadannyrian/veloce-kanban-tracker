import { z } from "zod";
import { ROLES, TASK_PRIORITIES, TASK_STATUSES, type TaskPriority } from "@/lib/constants";

/**
 * Zod schemas for EVERY mutation input. Each org-scoped schema carries
 * `orgSlug`, which `runAction` extracts first so the guard can run before the
 * rest of the payload is parsed.
 */

// ── primitives ───────────────────────────────────────────────────────────────

export const orgSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid workspace slug");

const id = z.string().trim().min(1).max(64);
export const roleSchema = z.enum(ROLES);
export const taskStatusSchema = z.enum(TASK_STATUSES);
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);

/** `YYYY-MM-DD` (what <input type="date"> produces); stored as UTC midnight. */
const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00.000Z`)), "Invalid date");

const title = z.string().trim().min(1, "Title is required").max(200, "Title is too long");
const markdown = z.string().max(10_000, "Description is too long (10,000 characters max)");
const name = z.string().trim().min(2, "Name must be at least 2 characters").max(80);

/** Only the field the guard needs; used by `runAction` before full parsing. */
export const orgScopedSchema = z.object({ orgSlug: orgSlugSchema });

// ── tasks ────────────────────────────────────────────────────────────────────

export const createTaskSchema = z.object({
  orgSlug: orgSlugSchema,
  projectId: id,
  title,
  description: markdown.nullish(),
  status: taskStatusSchema.default("TODO"),
  priority: taskPrioritySchema.default("MEDIUM"),
  assigneeId: id.nullish(),
  dueDate: dateOnly.nullish(),
});

export const updateTaskSchema = z
  .object({
    orgSlug: orgSlugSchema,
    taskId: id,
    title: title.optional(),
    description: markdown.nullable().optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assigneeId: id.nullable().optional(),
    dueDate: dateOnly.nullable().optional(),
  })
  .refine(
    (v) =>
      v.title !== undefined ||
      v.description !== undefined ||
      v.status !== undefined ||
      v.priority !== undefined ||
      v.assigneeId !== undefined ||
      v.dueDate !== undefined,
    { message: "Nothing to update" },
  );

/**
 * Drag-and-drop move. The client sends the ids of the cards that will sit
 * directly above (`prevId`) and below (`nextId`) the dropped card in the
 * destination column; the SERVER computes the fractional position from the
 * stored neighbour positions, so a client can never inject an arbitrary float.
 */
export const moveTaskSchema = z
  .object({
    orgSlug: orgSlugSchema,
    projectId: id,
    taskId: id,
    toStatus: taskStatusSchema,
    prevId: id.nullish(),
    nextId: id.nullish(),
  })
  .refine((v) => v.prevId == null || v.prevId !== v.taskId, { message: "Invalid neighbour" })
  .refine((v) => v.nextId == null || v.nextId !== v.taskId, { message: "Invalid neighbour" });

export const deleteTaskSchema = z.object({ orgSlug: orgSlugSchema, taskId: id });

// ── projects ─────────────────────────────────────────────────────────────────

const projectName = z.string().trim().min(2, "Name must be at least 2 characters").max(80);

export const createProjectSchema = z.object({ orgSlug: orgSlugSchema, name: projectName });
export const updateProjectSchema = z.object({ orgSlug: orgSlugSchema, projectId: id, name: projectName });
export const setProjectArchivedSchema = z.object({
  orgSlug: orgSlugSchema,
  projectId: id,
  archived: z.boolean(),
});

// ── members ──────────────────────────────────────────────────────────────────

export const inviteMemberSchema = z.object({
  orgSlug: orgSlugSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email("Enter a valid email address")),
  role: z.enum(["MEMBER", "VIEWER"]),
});

export const updateMemberRoleSchema = z.object({
  orgSlug: orgSlugSchema,
  membershipId: id,
  role: roleSchema,
});

export const removeMemberSchema = z.object({ orgSlug: orgSlugSchema, membershipId: id });

// ── organizations ────────────────────────────────────────────────────────────

/** User-level (not org-scoped): the caller is not yet a member of the new org. */
export const createOrgSchema = z.object({ name });
export const updateOrgSchema = z.object({ orgSlug: orgSlugSchema, name });
export const deleteOrgSchema = z.object({ orgSlug: orgSlugSchema, confirmSlug: z.string() });

export const resetDemoSchema = z.object({ orgSlug: orgSlugSchema });

// ── queries (read paths exposed as Server Actions) ───────────────────────────

export const taskHistorySchema = z.object({ orgSlug: orgSlugSchema, taskId: id });
export const activityPageSchema = z.object({
  orgSlug: orgSlugSchema,
  cursor: id.nullish(),
});

// ── URL-synced board filters ─────────────────────────────────────────────────

export interface BoardFilters {
  q?: string;
  priority?: TaskPriority;
  /** A user id, or the literal "unassigned". */
  assignee?: string;
}

type RawSearchParams = Record<string, string | string[] | undefined>;

/** Lenient: invalid or hostile query-string values are silently dropped. */
export function parseBoardFilters(searchParams: RawSearchParams): BoardFilters {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filters: BoardFilters = {};

  const q = z.string().trim().min(1).max(100).safeParse(first(searchParams.q));
  if (q.success) filters.q = q.data;

  const priority = taskPrioritySchema.safeParse(first(searchParams.priority));
  if (priority.success) filters.priority = priority.data;

  const assignee = id.safeParse(first(searchParams.assignee));
  if (assignee.success) filters.assignee = assignee.data;

  return filters;
}

export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;
export type MoveTaskInput = z.input<typeof moveTaskSchema>;
