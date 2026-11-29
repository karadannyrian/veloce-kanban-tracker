"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/constants";
import type { MemberDTO } from "@/lib/types";

// Radix Select forbids empty-string item values, so "no assignee" gets a sentinel.
export const UNASSIGNED = "__none__";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

export function StatusField({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: TaskStatus;
  onChange: (v: TaskStatus) => void;
  disabled?: boolean;
}) {
  return (
    <Field id={id} label="Status">
      <Select value={value} onValueChange={(v) => onChange(v as TaskStatus)} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TASK_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function PriorityField({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: TaskPriority;
  onChange: (v: TaskPriority) => void;
  disabled?: boolean;
}) {
  return (
    <Field id={id} label="Priority">
      <Select value={value} onValueChange={(v) => onChange(v as TaskPriority)} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TASK_PRIORITIES.map((p) => (
            <SelectItem key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function AssigneeField({
  id,
  value,
  onChange,
  members,
  disabled,
}: {
  id: string;
  /** user id, or null for unassigned */
  value: string | null;
  onChange: (v: string | null) => void;
  members: MemberDTO[];
  disabled?: boolean;
}) {
  return (
    <Field id={id} label="Assignee">
      <Select value={value ?? UNASSIGNED} onValueChange={(v) => onChange(v === UNASSIGNED ? null : v)} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
          {members.map((m) => (
            <SelectItem key={m.userId} value={m.userId}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
