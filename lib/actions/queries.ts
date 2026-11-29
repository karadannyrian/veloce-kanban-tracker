import { notFound } from "@/lib/errors";
import { getActivityPage } from "@/lib/data";
import { prisma } from "@/lib/db";
import { activityPageSchema, taskHistorySchema } from "@/lib/zod/schemas";
import { defineQuery } from "@/lib/actions/define";

/** Read paths exposed to Client Components. Same guard pipeline, VIEWER and up. */

export const taskHistory = defineQuery({
  name: "task.history",
  minRole: "VIEWER",
  schema: taskHistorySchema,
  async handler(ctx, input) {
    const task = await prisma.task.findFirst({
      where: { id: input.taskId, organizationId: ctx.organization.id },
      select: { id: true },
    });
    if (!task) throw notFound("Task not found.");
    return getActivityPage(ctx.organization.id, { taskId: task.id, take: 25 });
  },
});

export const activityPage = defineQuery({
  name: "activity.page",
  minRole: "VIEWER",
  schema: activityPageSchema,
  async handler(ctx, input) {
    return getActivityPage(ctx.organization.id, { cursor: input.cursor ?? null });
  },
});
