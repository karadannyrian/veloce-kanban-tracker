import type { AnyActionDefinition } from "@/lib/actions/define";
import { resetDemo } from "@/lib/actions/demo";
import { inviteMember, removeMember, updateMemberRole } from "@/lib/actions/members";
import { deleteOrg, updateOrg } from "@/lib/actions/orgs";
import { createProject, setProjectArchived, updateProject } from "@/lib/actions/projects";
import { createTask, deleteTask, moveTask, updateTask } from "@/lib/actions/tasks";

/**
 * Every org-scoped mutation, keyed by name. Powers the curl-able REST surface
 * (`POST /api/orgs/:orgSlug/actions/:name`) and the RBAC regression tests that
 * iterate this map. (`org.create` is user-level, so it lives outside.)
 */
export const ACTIONS = {
  "task.create": createTask,
  "task.update": updateTask,
  "task.move": moveTask,
  "task.delete": deleteTask,
  "project.create": createProject,
  "project.update": updateProject,
  "project.setArchived": setProjectArchived,
  "member.invite": inviteMember,
  "member.updateRole": updateMemberRole,
  "member.remove": removeMember,
  "org.update": updateOrg,
  "org.delete": deleteOrg,
  "demo.reset": resetDemo,
} as const satisfies Record<string, AnyActionDefinition>;

export type ActionName = keyof typeof ACTIONS;

export function findAction(name: string): AnyActionDefinition | undefined {
  return Object.hasOwn(ACTIONS, name) ? (ACTIONS as Record<string, AnyActionDefinition>)[name] : undefined;
}
