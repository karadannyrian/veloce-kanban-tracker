import { writeActivity } from "@/lib/activity";
import { prisma, type Tx } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { displayName } from "@/lib/utils";
import { inviteMemberSchema, removeMemberSchema, updateMemberRoleSchema } from "@/lib/zod/schemas";
import { defineAction } from "@/lib/actions/define";

const LAST_ADMIN = "A workspace needs at least one admin. Promote someone else first.";

/**
 * Row-locks the org's admin memberships for the rest of the transaction.
 * Two admins demoting/removing each other concurrently would otherwise both
 * pass the "is there another admin?" check and leave the org with none.
 */
async function lockAdmins(tx: Tx, organizationId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Membership" WHERE "organizationId" = ${organizationId} AND "role" = 'ADMIN' FOR UPDATE`;
}

async function otherAdminCount(tx: Tx, organizationId: string, excludingMembershipId: string): Promise<number> {
  return tx.membership.count({
    where: { organizationId, role: "ADMIN", NOT: { id: excludingMembershipId } },
  });
}

export const inviteMember = defineAction({
  name: "member.invite",
  minRole: "ADMIN",
  schema: inviteMemberSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      // $0 architecture: no SMTP. Invites attach an existing Veloce account directly.
      const invitee = await tx.user.findUnique({
        where: { email: input.email },
        select: { id: true, name: true, email: true },
      });
      if (!invitee) throw notFound("No Veloce account uses that email yet. Ask them to sign up first, then invite them.");

      const already = await tx.membership.findFirst({
        where: { userId: invitee.id, organizationId: organization.id },
        select: { id: true },
      });
      if (already) throw conflict("That person is already a member of this workspace.");

      const membership = await tx.membership.create({
        data: { userId: invitee.id, organizationId: organization.id, role: input.role },
        select: { id: true },
      });

      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "ADD_MEMBER",
        metadata: { memberUserId: invitee.id, memberName: displayName(invitee), role: input.role },
      });
      return { membershipId: membership.id };
    });
  },
});

export const updateMemberRole = defineAction({
  name: "member.updateRole",
  minRole: "ADMIN",
  schema: updateMemberRoleSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      await lockAdmins(tx, organization.id);

      // Scoped by organizationId: a membership id from another org is simply "not found".
      const target = await tx.membership.findFirst({
        where: { id: input.membershipId, organizationId: organization.id },
        select: { id: true, role: true, user: { select: { id: true, name: true, email: true } } },
      });
      if (!target) throw notFound("Member not found.");
      if (target.role === input.role) return { membershipId: target.id, role: target.role };

      if (target.role === "ADMIN" && (await otherAdminCount(tx, organization.id, target.id)) === 0) {
        throw conflict(LAST_ADMIN);
      }

      await tx.membership.update({ where: { id: target.id }, data: { role: input.role } });
      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "UPDATE_ROLE",
        metadata: {
          memberUserId: target.user.id,
          memberName: displayName(target.user),
          from: target.role,
          to: input.role,
        },
      });
      return { membershipId: target.id, role: input.role };
    });
  },
});

export const removeMember = defineAction({
  name: "member.remove",
  minRole: "ADMIN",
  schema: removeMemberSchema,
  async handler(ctx, input) {
    const { organization, user } = ctx;
    return prisma.$transaction(async (tx) => {
      await lockAdmins(tx, organization.id);

      const target = await tx.membership.findFirst({
        where: { id: input.membershipId, organizationId: organization.id },
        select: { id: true, role: true, user: { select: { id: true, name: true, email: true } } },
      });
      if (!target) throw notFound("Member not found.");

      if (target.role === "ADMIN" && (await otherAdminCount(tx, organization.id, target.id)) === 0) {
        throw conflict(LAST_ADMIN);
      }

      // Their tasks stay on the board but become unassigned.
      await tx.task.updateMany({
        where: { organizationId: organization.id, assigneeId: target.user.id },
        data: { assigneeId: null },
      });
      await tx.membership.delete({ where: { id: target.id } });

      await writeActivity(tx, {
        organizationId: organization.id,
        actorId: user.id,
        action: "REMOVE_MEMBER",
        metadata: { memberUserId: target.user.id, memberName: displayName(target.user) },
      });
      return { removedSelf: target.user.id === user.id };
    });
  },
});
