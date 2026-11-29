import { writeActivity } from "@/lib/activity";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { createProjectSchema, setProjectArchivedSchema, updateProjectSchema } from "@/lib/zod/schemas";
import { defineAction } from "@/lib/actions/define";

export const createProject = defineAction({
  name: "project.create",
  minRole: "ADMIN",
  schema: createProjectSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: { organizationId: organization.id, name: input.name },
        select: { id: true, name: true },
      });
      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "CREATE_PROJECT",
        metadata: { projectId: project.id, projectName: project.name },
      });
      return { id: project.id };
    });
  },
});

export const updateProject = defineAction({
  name: "project.update",
  minRole: "ADMIN",
  schema: updateProjectSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: input.projectId, organizationId: organization.id },
        select: { id: true, name: true },
      });
      if (!project) throw notFound("Project not found.");
      if (project.name === input.name) return { id: project.id };

      await tx.project.update({ where: { id: project.id, organizationId: organization.id }, data: { name: input.name } });
      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "UPDATE_PROJECT",
        metadata: { projectId: project.id, from: project.name, to: input.name },
      });
      return { id: project.id };
    });
  },
});

export const setProjectArchived = defineAction({
  name: "project.setArchived",
  minRole: "ADMIN",
  schema: setProjectArchivedSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: input.projectId, organizationId: organization.id },
        select: { id: true, name: true, archived: true },
      });
      if (!project) throw notFound("Project not found.");
      if (project.archived === input.archived) return { id: project.id, archived: project.archived };

      await tx.project.update({
        where: { id: project.id, organizationId: organization.id },
        data: { archived: input.archived },
      });
      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: input.archived ? "ARCHIVE_PROJECT" : "UNARCHIVE_PROJECT",
        metadata: { projectId: project.id, projectName: project.name },
      });
      return { id: project.id, archived: input.archived };
    });
  },
});
