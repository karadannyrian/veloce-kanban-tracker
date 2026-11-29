"use server";

import type { z } from "zod";
import { runAction, runUserAction } from "@/lib/actions/define";
import { resetDemo } from "@/lib/actions/demo";
import { createOrg, deleteOrg, updateOrg } from "@/lib/actions/orgs";
import type { createOrgSchema, deleteOrgSchema, resetDemoSchema, updateOrgSchema } from "@/lib/zod/schemas";

export async function createOrgAction(input: z.input<typeof createOrgSchema>) {
  return runUserAction(createOrg, input);
}

export async function updateOrgAction(input: z.input<typeof updateOrgSchema>) {
  return runAction(updateOrg, input);
}

export async function deleteOrgAction(input: z.input<typeof deleteOrgSchema>) {
  return runAction(deleteOrg, input, { revalidate: false });
}

export async function resetDemoAction(input: z.input<typeof resetDemoSchema>) {
  return runAction(resetDemo, input);
}
