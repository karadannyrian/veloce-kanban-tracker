"use server";

import { runAction } from "@/lib/actions/define";
import { createTask, deleteTask, moveTask, updateTask } from "@/lib/actions/tasks";
import type { CreateTaskInput, MoveTaskInput, UpdateTaskInput } from "@/lib/zod/schemas";
import { deleteTaskSchema } from "@/lib/zod/schemas";
import type { z } from "zod";

export async function createTaskAction(input: CreateTaskInput) {
  return runAction(createTask, input);
}

export async function updateTaskAction(input: UpdateTaskInput) {
  return runAction(updateTask, input);
}

export async function moveTaskAction(input: MoveTaskInput) {
  return runAction(moveTask, input);
}

export async function deleteTaskAction(input: z.input<typeof deleteTaskSchema>) {
  return runAction(deleteTask, input);
}
