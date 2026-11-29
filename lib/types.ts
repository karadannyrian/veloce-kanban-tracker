import type { Role, TaskPriority, TaskStatus } from "@/lib/constants";

/** Serializable DTOs passed from Server → Client Components. */

export interface TaskDTO {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  assigneeId: string | null;
  /** `YYYY-MM-DD` (UTC date) */
  dueDate: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemberDTO {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
}

export interface ActivityDTO {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  metadata: unknown;
  createdAt: string;
}

export interface OrgSummary {
  id: string;
  slug: string;
  name: string;
  isDemo: boolean;
  role: Role;
}
