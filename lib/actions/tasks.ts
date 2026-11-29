import type { Prisma } from "@/generated/prisma/client";
import { writeActivity } from "@/lib/activity";
import { POSITION_STEP, PRIORITY_LABEL, type TaskStatus } from "@/lib/constants";
import { prisma, type Tx } from "@/lib/db";
import { conflict, forbidden, notFound } from "@/lib/errors";
import { calculatePosition, insertAfter, needsRebalance, rebalance } from "@/lib/fractional-index";
import { fromDateOnly, toDateOnly } from "@/lib/format";
import { canDeleteTask } from "@/lib/permissions";
import {
  createTaskSchema,
  deleteTaskSchema,
  moveTaskSchema,
  updateTaskSchema,
} from "@/lib/zod/schemas";
import { defineAction } from "@/lib/actions/define";

const STALE_BOARD = "The board changed while you were dragging. Refreshed — please try again.";

async function loadActiveProject(tx: Tx, organizationId: string, projectId: string) {
  const project = await tx.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, name: true, archived: true },
  });
  if (!project) throw notFound("Project not found.");
  if (project.archived) throw conflict("This project is archived and read-only.");
  return project;
}

async function assertAssigneeIsMember(tx: Tx, organizationId: string, assigneeId: string) {
  const member = await tx.membership.findFirst({ where: { userId: assigneeId, organizationId }, select: { id: true } });
  if (!member) throw notFound("Assignee is not a member of this workspace.");
}

async function lastPosition(tx: Tx, where: { organizationId: string; projectId: string; status: TaskStatus }, excludeId?: string) {
  const last = await tx.task.findFirst({
    where: { ...where, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return last ? last.position : 0;
}

/** Renumbers one column (STEP-spaced) with `taskId` placed after `afterId`. Returns the moved task's new position. */
async function rebalanceColumn(
  tx: Tx,
  scope: { organizationId: string; projectId: string; status: TaskStatus },
  taskId: string,
  afterId: string | null,
): Promise<number> {
  const column = await tx.task.findMany({
    where: { ...scope, NOT: { id: taskId } },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, position: true },
  });
  const order = insertAfter(column.map((t) => t.id), taskId, afterId);
  const positions = rebalance(order);
  for (const other of column) {
    const next = positions.get(other.id);
    if (next !== undefined && next !== other.position) {
      await tx.task.update({ where: { id: other.id, organizationId: scope.organizationId }, data: { position: next } });
    }
  }
  return positions.get(taskId) ?? POSITION_STEP;
}

// ── task.create ──────────────────────────────────────────────────────────────

export const createTask = defineAction({
  name: "task.create",
  minRole: "MEMBER",
  schema: createTaskSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      const project = await loadActiveProject(tx, organization.id, input.projectId);
      if (input.assigneeId) await assertAssigneeIsMember(tx, organization.id, input.assigneeId);

      const position =
        (await lastPosition(tx, { organizationId: organization.id, projectId: project.id, status: input.status })) +
        POSITION_STEP;

      const task = await tx.task.create({
        data: {
          organizationId: organization.id, // always from the verified membership, never from input
          projectId: project.id,
          title: input.title,
          description: input.description ?? null,
          status: input.status,
          priority: input.priority,
          position,
          assigneeId: input.assigneeId ?? null,
          dueDate: fromDateOnly(input.dueDate),
          createdById: user.id,
        },
        select: { id: true, title: true },
      });

      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "CREATE_TASK",
        metadata: {
          taskId: task.id,
          taskTitle: task.title,
          projectId: project.id,
          projectName: project.name,
          status: input.status,
        },
      });

      return { id: task.id };
    });
  },
});

// ── task.update ──────────────────────────────────────────────────────────────

export const updateTask = defineAction({
  name: "task.update",
  minRole: "MEMBER",
  schema: updateTaskSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: input.taskId, organizationId: organization.id },
        include: { assignee: { select: { name: true, email: true } } },
      });
      if (!task) throw notFound("Task not found.");
      const project = await loadActiveProject(tx, organization.id, task.projectId);

      if (input.assigneeId) await assertAssigneeIsMember(tx, organization.id, input.assigneeId);

      const changes: Array<{
        field: "title" | "description" | "priority" | "assignee" | "dueDate";
        from: string | null;
        to: string | null;
      }> = [];
      const data: Prisma.TaskUncheckedUpdateInput = {};

      if (input.title !== undefined && input.title !== task.title) {
        data.title = input.title;
        changes.push({ field: "title", from: task.title, to: input.title });
      }
      if (input.description !== undefined && (input.description ?? null) !== task.description) {
        data.description = input.description;
        changes.push({ field: "description", from: null, to: null }); // never copy long text into the log
      }
      if (input.priority !== undefined && input.priority !== task.priority) {
        data.priority = input.priority;
        changes.push({ field: "priority", from: PRIORITY_LABEL[task.priority], to: PRIORITY_LABEL[input.priority] });
      }
      if (input.assigneeId !== undefined && input.assigneeId !== task.assigneeId) {
        data.assigneeId = input.assigneeId;
        const next = input.assigneeId
          ? await tx.user.findUnique({ where: { id: input.assigneeId }, select: { name: true, email: true } })
          : null;
        changes.push({
          field: "assignee",
          from: task.assignee ? (task.assignee.name ?? task.assignee.email) : null,
          to: next ? (next.name ?? next.email) : null,
        });
      }
      if (input.dueDate !== undefined && input.dueDate !== toDateOnly(task.dueDate)) {
        data.dueDate = fromDateOnly(input.dueDate);
        changes.push({ field: "dueDate", from: toDateOnly(task.dueDate), to: input.dueDate });
      }

      const statusChanged = input.status !== undefined && input.status !== task.status;
      if (statusChanged && input.status) {
        data.status = input.status;
        data.position =
          (await lastPosition(tx, { organizationId: organization.id, projectId: task.projectId, status: input.status }, task.id)) +
          POSITION_STEP;
      }

      if (Object.keys(data).length === 0) return { id: task.id, changed: false };

      await tx.task.update({ where: { id: task.id, organizationId: organization.id }, data });

      const ref = {
        taskId: task.id,
        taskTitle: input.title ?? task.title,
        projectId: project.id,
        projectName: project.name,
      };
      if (changes.length > 0) {
        await writeActivity(tx, {
          organizationId: organization.id,
          actorId: user.id,
          action: "UPDATE_TASK",
          metadata: { ...ref, changes },
        });
      }
      if (statusChanged && input.status) {
        await writeActivity(tx, {
          organizationId: organization.id,
          actorId: user.id,
          action: "MOVE_TASK",
          metadata: { ...ref, from: task.status, to: input.status },
        });
      }

      return { id: task.id, changed: true };
    });
  },
});

// ── task.move (drag & drop) ──────────────────────────────────────────────────

export const moveTask = defineAction({
  name: "task.move",
  minRole: "MEMBER",
  schema: moveTaskSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      const project = await loadActiveProject(tx, organization.id, input.projectId);

      const task = await tx.task.findFirst({
        where: { id: input.taskId, projectId: project.id, organizationId: organization.id },
        select: { id: true, title: true, status: true },
      });
      if (!task) throw notFound("Task not found.");

      const scope = { organizationId: organization.id, projectId: project.id, status: input.toStatus };

      // Neighbours must live in the destination column of THIS org+project, or the board is stale.
      const wanted = [input.prevId, input.nextId].filter((v): v is string => typeof v === "string");
      const found = wanted.length
        ? await tx.task.findMany({
            where: { ...scope, id: { in: wanted }, NOT: { id: task.id } },
            select: { id: true, position: true },
          })
        : [];
      const prev = input.prevId ? found.find((t) => t.id === input.prevId) : undefined;
      const next = input.nextId ? found.find((t) => t.id === input.nextId) : undefined;
      if ((input.prevId && !prev) || (input.nextId && !next)) throw conflict(STALE_BOARD);

      let position: number;
      if (!prev && !next) {
        position = (await lastPosition(tx, scope, task.id)) + POSITION_STEP; // empty column / append
      } else if (needsRebalance(prev?.position ?? null, next?.position ?? null)) {
        position = await rebalanceColumn(tx, scope, task.id, prev?.id ?? null);
      } else {
        position = calculatePosition(prev?.position ?? null, next?.position ?? null);
      }

      await tx.task.update({
        where: { id: task.id, organizationId: organization.id },
        data: { status: input.toStatus, position },
      });

      const ref = { taskId: task.id, taskTitle: task.title, projectId: project.id, projectName: project.name };
      if (task.status !== input.toStatus) {
        await writeActivity(tx, {
          organizationId: organization.id,
          actorId: user.id,
          action: "MOVE_TASK",
          metadata: { ...ref, from: task.status, to: input.toStatus },
        });
      } else {
        await writeActivity(tx, {
          organizationId: organization.id,
          actorId: user.id,
          action: "REORDER_TASK",
          metadata: { ...ref, status: input.toStatus },
        });
      }

      return { id: task.id, status: input.toStatus, position };
    });
  },
});

// ── task.delete ──────────────────────────────────────────────────────────────

export const deleteTask = defineAction({
  name: "task.delete",
  minRole: "MEMBER",
  schema: deleteTaskSchema,
  async handler(ctx, input) {
    const { organization, user, role } = ctx;
    return prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: input.taskId, organizationId: organization.id },
        select: { id: true, title: true, projectId: true, createdById: true },
      });
      if (!task) throw notFound("Task not found.");

      // ADMIN: any task. MEMBER: only tasks they created.
      if (!canDeleteTask(role, task, user.id)) throw forbidden("ADMIN", "You can only delete tasks you created.");

      const project = await loadActiveProject(tx, organization.id, task.projectId);

      await tx.task.delete({ where: { id: task.id, organizationId: organization.id } });

      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "DELETE_TASK",
        metadata: { taskId: task.id, taskTitle: task.title, projectId: project.id, projectName: project.name },
      });

      return { id: task.id };
    });
  },
});
