import { Badge } from "@/components/ui/badge";
import { PRIORITY_LABEL, ROLE_LABEL, type Role, type TaskPriority } from "@/lib/constants";

const PRIORITY_VARIANT = { LOW: "low", MEDIUM: "medium", HIGH: "high", URGENT: "urgent" } as const;
const ROLE_VARIANT = { ADMIN: "default", MEMBER: "secondary", VIEWER: "outline" } as const;

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <Badge variant={PRIORITY_VARIANT[priority]}>{PRIORITY_LABEL[priority]}</Badge>;
}

export function RoleBadge({ role }: { role: Role }) {
  return <Badge variant={ROLE_VARIANT[role]}>{ROLE_LABEL[role]}</Badge>;
}
