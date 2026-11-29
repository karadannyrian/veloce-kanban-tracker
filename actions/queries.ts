"use server";

import type { z } from "zod";
import { runAction } from "@/lib/actions/define";
import { activityPage, taskHistory } from "@/lib/actions/queries";
import type { activityPageSchema, taskHistorySchema } from "@/lib/zod/schemas";

export async function taskHistoryAction(input: z.input<typeof taskHistorySchema>) {
  return runAction(taskHistory, input, { revalidate: false });
}

export async function activityPageAction(input: z.input<typeof activityPageSchema>) {
  return runAction(activityPage, input, { revalidate: false });
}
