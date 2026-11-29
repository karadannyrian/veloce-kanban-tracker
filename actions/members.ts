"use server";

import type { z } from "zod";
import { runAction } from "@/lib/actions/define";
import { inviteMember, removeMember, updateMemberRole } from "@/lib/actions/members";
import type { inviteMemberSchema, removeMemberSchema, updateMemberRoleSchema } from "@/lib/zod/schemas";

export async function inviteMemberAction(input: z.input<typeof inviteMemberSchema>) {
  return runAction(inviteMember, input);
}

export async function updateMemberRoleAction(input: z.input<typeof updateMemberRoleSchema>) {
  return runAction(updateMemberRole, input);
}

export async function removeMemberAction(input: z.input<typeof removeMemberSchema>) {
  return runAction(removeMember, input);
}
