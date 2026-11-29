"use server";

import type { z } from "zod";
import { runAction } from "@/lib/actions/define";
import { createProject, setProjectArchived, updateProject } from "@/lib/actions/projects";
import type { createProjectSchema, setProjectArchivedSchema, updateProjectSchema } from "@/lib/zod/schemas";

export async function createProjectAction(input: z.input<typeof createProjectSchema>) {
  return runAction(createProject, input);
}

export async function updateProjectAction(input: z.input<typeof updateProjectSchema>) {
  return runAction(updateProject, input);
}

export async function setProjectArchivedAction(input: z.input<typeof setProjectArchivedSchema>) {
  return runAction(setProjectArchived, input);
}
