import {
  ArchiveIcon,
  ArrowRightLeftIcon,
  FolderPlusIcon,
  GripVerticalIcon,
  PencilIcon,
  PlusCircleIcon,
  RotateCcwIcon,
  ShieldIcon,
  Trash2Icon,
  UserMinusIcon,
  UserPlusIcon,
  type LucideIcon,
} from "lucide-react";
import { PRIORITY_LABEL, ROLE_LABEL, STATUS_LABEL, type TaskPriority } from "@/lib/constants";
import { formatDueDate, formatRelative } from "@/lib/format";
import type { ActivityDTO } from "@/lib/types";
import { parseActivity, type ActivityPayload } from "@/lib/zod/activity";

const B = ({ children }: { children: React.ReactNode }) => <strong className="font-semibold">{children}</strong>;

const status = (s: keyof typeof STATUS_LABEL) => STATUS_LABEL[s];

function changeValue(field: string, value: string | null): string {
  if (value === null || value === "") return "none";
  if (field === "priority") return PRIORITY_LABEL[value as TaskPriority] ?? value;
  if (field === "dueDate") return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDueDate(value) : value;
  if (field === "description") return "…";
  return value;
}

const FIELD_LABEL: Record<string, string> = {
  title: "title",
  description: "description",
  priority: "priority",
  assignee: "assignee",
  dueDate: "due date",
};

function describe(p: ActivityPayload): { icon: LucideIcon; text: React.ReactNode } {
  switch (p.action) {
    case "CREATE_PROJECT":
      return { icon: FolderPlusIcon, text: <>created project <B>{p.metadata.projectName}</B></> };
    case "UPDATE_PROJECT":
      return { icon: PencilIcon, text: <>renamed project <B>{p.metadata.from}</B> to <B>{p.metadata.to}</B></> };
    case "ARCHIVE_PROJECT":
      return { icon: ArchiveIcon, text: <>archived project <B>{p.metadata.projectName}</B></> };
    case "UNARCHIVE_PROJECT":
      return { icon: ArchiveIcon, text: <>restored project <B>{p.metadata.projectName}</B></> };
    case "CREATE_TASK":
      return {
        icon: PlusCircleIcon,
        text: <>created <B>{p.metadata.taskTitle}</B> in {status(p.metadata.status)} <span className="text-muted-foreground">({p.metadata.projectName})</span></>,
      };
    case "UPDATE_TASK":
      return {
        icon: PencilIcon,
        text: (
          <>
            updated <B>{p.metadata.taskTitle}</B>:{" "}
            {p.metadata.changes
              .map((c) =>
                c.field === "title" || c.field === "description"
                  ? `${FIELD_LABEL[c.field]} edited`
                  : `${FIELD_LABEL[c.field]} ${changeValue(c.field, c.from)} → ${changeValue(c.field, c.to)}`,
              )
              .join(", ")}
          </>
        ),
      };
    case "MOVE_TASK":
      return {
        icon: ArrowRightLeftIcon,
        text: <>moved <B>{p.metadata.taskTitle}</B> from {status(p.metadata.from)} → {status(p.metadata.to)}</>,
      };
    case "REORDER_TASK":
      return { icon: GripVerticalIcon, text: <>reordered <B>{p.metadata.taskTitle}</B> in {status(p.metadata.status)}</> };
    case "DELETE_TASK":
      return { icon: Trash2Icon, text: <>deleted <B>{p.metadata.taskTitle}</B> <span className="text-muted-foreground">({p.metadata.projectName})</span></> };
    case "ADD_MEMBER":
      return { icon: UserPlusIcon, text: <>added <B>{p.metadata.memberName}</B> as {ROLE_LABEL[p.metadata.role].toLowerCase()}</> };
    case "UPDATE_ROLE":
      return {
        icon: ShieldIcon,
        text: <>changed <B>{p.metadata.memberName}</B>&apos;s role from {ROLE_LABEL[p.metadata.from]} → {ROLE_LABEL[p.metadata.to]}</>,
      };
    case "REMOVE_MEMBER":
      return { icon: UserMinusIcon, text: <>removed <B>{p.metadata.memberName}</B></> };
    case "CREATE_ORG":
      return { icon: FolderPlusIcon, text: <>created the workspace <B>{p.metadata.orgName}</B></> };
    case "UPDATE_ORG":
      return { icon: PencilIcon, text: <>renamed the workspace <B>{p.metadata.from}</B> to <B>{p.metadata.to}</B></> };
    case "RESET_DEMO":
      return { icon: RotateCcwIcon, text: <>reset the demo data ({p.metadata.taskCount} tasks)</> };
  }
}

/** One audit row, rendered from its Zod-typed metadata. Unknown/corrupt rows degrade to a generic line. */
export function ActivityItem({ item, compact = false }: { item: ActivityDTO; compact?: boolean }) {
  const parsed = parseActivity(item.action, item.metadata);
  const { icon: Icon, text } = parsed
    ? describe(parsed)
    : { icon: PencilIcon, text: <>performed {item.action.toLowerCase().replaceAll("_", " ")}</> };

  return (
    <li className="flex gap-3 py-3">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden="true">
        <Icon className="size-3.5 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className={compact ? "leading-snug" : "leading-relaxed"}>
          <B>{item.actorName}</B> {text}
        </p>
        <time
          dateTime={item.createdAt}
          title={new Date(item.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC"}
          className="text-xs text-muted-foreground"
          suppressHydrationWarning
        >
          {formatRelative(item.createdAt)}
        </time>
      </div>
    </li>
  );
}
