import { ROLE_RANK, type Role } from "@/lib/constants";

/**
 * Pure RBAC helpers shared by the server (authoritative) and the UI (hints only).
 * The RBAC matrix from the product spec lives here and nowhere else.
 */

export function hasRole(actual: Role, minimum: Role): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[minimum];
}

export type Capability =
  | "view"
  | "task:write" // create / edit / drag
  | "project:write" // create / edit / archive
  | "member:manage" // invite / change role / remove
  | "org:manage" // settings / delete
  | "demo:reset";

export const CAPABILITY_MIN_ROLE: Record<Capability, Role> = {
  view: "VIEWER",
  "task:write": "MEMBER",
  "project:write": "ADMIN",
  "member:manage": "ADMIN",
  "org:manage": "ADMIN",
  "demo:reset": "VIEWER",
};

export function can(role: Role, capability: Capability): boolean {
  return hasRole(role, CAPABILITY_MIN_ROLE[capability]);
}

/** ADMIN: any task. MEMBER: only tasks they created. VIEWER: never. */
export function canDeleteTask(role: Role, task: { createdById: string }, userId: string): boolean {
  if (role === "ADMIN") return true;
  if (role === "MEMBER") return task.createdById === userId;
  return false;
}

export const DENIAL_REASON: Record<Capability, string> = {
  view: "You don't have access to this workspace.",
  "task:write": "Viewers have read-only access.",
  "project:write": "Only admins can manage projects.",
  "member:manage": "Only admins can manage members.",
  "org:manage": "Only admins can change workspace settings.",
  "demo:reset": "",
};
