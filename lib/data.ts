import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ACTIVITY_PAGE_SIZE, type Role } from "@/lib/constants";
import { toDateOnly } from "@/lib/format";
import type { ActivityDTO, MemberDTO, OrgSummary, TaskDTO } from "@/lib/types";
import { displayName } from "@/lib/utils";
import type { BoardFilters } from "@/lib/zod/schemas";

/**
 * Read layer. Every function takes the `organizationId` that came out of
 * `requireMembership` and puts it in the `where` clause — a project/task id
 * from the URL that belongs to another tenant simply matches zero rows.
 */

type TaskRow = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskDTO["status"];
  priority: TaskDTO["priority"];
  position: number;
  assigneeId: string | null;
  dueDate: Date | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
};

export function toTaskDTO(row: TaskRow): TaskDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    position: row.position,
    assigneeId: row.assigneeId,
    dueDate: toDateOnly(row.dueDate),
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getUserOrganizations(userId: string): Promise<OrgSummary[]> {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    orderBy: { organization: { createdAt: "asc" } },
    select: { role: true, organization: { select: { id: true, slug: true, name: true, isDemo: true } } },
  });
  return memberships.map((m) => ({ ...m.organization, role: m.role }));
}

export interface ProjectSummary {
  id: string;
  name: string;
  archived: boolean;
  createdAt: string;
  total: number;
  done: number;
}

export async function getProjects(organizationId: string, opts: { includeArchived: boolean }): Promise<ProjectSummary[]> {
  const [projects, counts] = await Promise.all([
    prisma.project.findMany({
      where: { organizationId, ...(opts.includeArchived ? {} : { archived: false }) },
      orderBy: [{ archived: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, archived: true, createdAt: true },
    }),
    prisma.task.groupBy({
      by: ["projectId", "status"],
      where: { organizationId },
      _count: { _all: true },
    }),
  ]);

  return projects.map((p) => {
    const mine = counts.filter((c) => c.projectId === p.id);
    return {
      id: p.id,
      name: p.name,
      archived: p.archived,
      createdAt: p.createdAt.toISOString(),
      total: mine.reduce((sum, c) => sum + c._count._all, 0),
      done: mine.filter((c) => c.status === "DONE").reduce((sum, c) => sum + c._count._all, 0),
    };
  });
}

/** Null when the project doesn't exist OR belongs to another organization (IDOR-safe). */
export function getProject(organizationId: string, projectId: string) {
  return prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, name: true, archived: true },
  });
}

export function getProjectTaskCount(organizationId: string, projectId: string): Promise<number> {
  return prisma.task.count({ where: { organizationId, projectId } });
}

export async function getBoardTasks(organizationId: string, projectId: string, filters: BoardFilters): Promise<TaskDTO[]> {
  const where: Prisma.TaskWhereInput = {
    organizationId,
    projectId,
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.assignee
      ? { assigneeId: filters.assignee === "unassigned" ? null : filters.assignee }
      : {}),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: "insensitive" } },
            { description: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  // status+position ordering matches @@index([projectId, status, position])
  const rows = await prisma.task.findMany({
    where,
    orderBy: [{ status: "asc" }, { position: "asc" }, { id: "asc" }],
    take: 500,
  });
  return rows.map(toTaskDTO);
}

export async function getMembers(organizationId: string): Promise<MemberDTO[]> {
  const rows = await prisma.membership.findMany({
    where: { organizationId },
    select: {
      id: true,
      role: true,
      user: { select: { id: true, name: true, email: true, image: true } },
    },
  });
  const order: Record<Role, number> = { ADMIN: 0, MEMBER: 1, VIEWER: 2 };
  return rows
    .map((m) => ({
      membershipId: m.id,
      userId: m.user.id,
      name: displayName(m.user),
      email: m.user.email,
      image: m.user.image,
      role: m.role,
    }))
    .sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name));
}

export async function getActivityPage(
  organizationId: string,
  opts: { cursor?: string | null; take?: number; taskId?: string } = {},
): Promise<{ items: ActivityDTO[]; nextCursor: string | null }> {
  const take = opts.take ?? ACTIVITY_PAGE_SIZE;

  const rows = await prisma.activity.findMany({
    where: {
      organizationId,
      ...(opts.taskId ? { metadata: { path: ["taskId"], equals: opts.taskId } } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;

  const actorIds = [...new Set(page.map((r) => r.actorId))];
  const actors = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, email: true } })
    : [];
  const nameById = new Map(actors.map((a) => [a.id, displayName(a)]));

  return {
    items: page.map((r) => ({
      id: r.id,
      actorId: r.actorId,
      actorName: nameById.get(r.actorId) ?? "Former member",
      action: r.action,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}
