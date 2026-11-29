import { writeActivity } from "@/lib/activity";
import { prisma } from "@/lib/db";
import { conflict, forbidden } from "@/lib/errors";
import { candidateSlug } from "@/lib/slug";
import { createOrgSchema, deleteOrgSchema, updateOrgSchema } from "@/lib/zod/schemas";
import { defineAction, defineUserAction } from "@/lib/actions/define";

/**
 * org.create is the one action that cannot use requireMembership (the caller
 * is not a member of an org that doesn't exist yet). It still requires a
 * session and Zod input, and the creator becomes the first ADMIN in the same
 * transaction as the CREATE_ORG audit row.
 */
export const createOrg = defineUserAction({
  name: "org.create",
  schema: createOrgSchema,
  async handler(ctx, input) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = candidateSlug(input.name, attempt);
      try {
        return await prisma.$transaction(async (tx) => {
          const organization = await tx.organization.create({
            data: { slug, name: input.name },
            select: { id: true, slug: true },
          });
          await tx.membership.create({
            data: { userId: ctx.user.id, organizationId: organization.id, role: "ADMIN" },
          });
          await writeActivity(tx, {
            organizationId: organization.id,
            actorId: ctx.user.id,
            action: "CREATE_ORG",
            metadata: { orgName: input.name },
          });
          return { slug: organization.slug };
        });
      } catch (error) {
        if ((error as { code?: string } | null)?.code === "P2002") continue; // slug taken → retry with suffix
        throw error;
      }
    }
    throw conflict("Couldn't find a free workspace URL. Try a different name.");
  },
});

export const updateOrg = defineAction({
  name: "org.update",
  minRole: "ADMIN",
  schema: updateOrgSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      if (organization.name === input.name) return { name: organization.name };
      await tx.organization.update({ where: { id: organization.id }, data: { name: input.name } });
      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "UPDATE_ORG",
        metadata: { from: organization.name, to: input.name },
      });
      return { name: input.name };
    });
  },
});

/**
 * AUDIT EXCEPTION (documented in README): deleting an org destroys the very
 * Activity table that would record it, so this is the only mutation without an
 * Activity row. It is logged to the platform log instead.
 */
export const deleteOrg = defineAction({
  name: "org.delete",
  minRole: "ADMIN",
  schema: deleteOrgSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    if (organization.isDemo) throw forbidden("ADMIN", "Demo workspaces can't be deleted — use “Reset Demo Data”.");
    if (input.confirmSlug !== organization.slug) throw conflict("Type the workspace URL exactly to confirm.");

    return prisma.$transaction(async (tx) => {
      const organizationId = organization.id;
      await tx.task.deleteMany({ where: { organizationId } });
      await tx.project.deleteMany({ where: { organizationId } });
      await tx.activity.deleteMany({ where: { organizationId } });
      await tx.membership.deleteMany({ where: { organizationId } });
      await tx.organization.delete({ where: { id: organizationId } });
      console.info(JSON.stringify({ event: "org.deleted", organizationId, slug: organization.slug, actorId: user.id }));
      return { deleted: true as const };
    });
  },
});
