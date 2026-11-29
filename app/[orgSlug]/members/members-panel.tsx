"use client";

import { Loader2Icon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { inviteMemberAction, removeMemberAction, updateMemberRoleAction } from "@/actions/members";
import { RoleBadge } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UserAvatar } from "@/components/user-avatar";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/constants";
import { describeError } from "@/lib/errors";
import type { MemberDTO } from "@/lib/types";

const LAST_ADMIN_HINT = "This is the only admin. Promote someone else first.";

export function MembersPanel({
  orgSlug,
  members,
  currentUserId,
  canManage,
}: {
  orgSlug: string;
  members: MemberDTO[];
  currentUserId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [toRemove, setToRemove] = useState<MemberDTO | null>(null);
  const adminCount = members.filter((m) => m.role === "ADMIN").length;

  function changeRole(member: MemberDTO, role: Role) {
    setPendingId(member.membershipId);
    startTransition(async () => {
      try {
        const result = await updateMemberRoleAction({ orgSlug, membershipId: member.membershipId, role });
        if (result.ok) toast.success(`${member.name} is now ${ROLE_LABEL[role].toLowerCase()}.`);
        else toast.error(describeError(result.error));
      } catch {
        toast.error("Couldn't reach the server. Role was not changed.");
      } finally {
        setPendingId(null);
      }
    });
  }

  function remove(member: MemberDTO) {
    setPendingId(member.membershipId);
    startTransition(async () => {
      try {
        const result = await removeMemberAction({ orgSlug, membershipId: member.membershipId });
        if (!result.ok) {
          toast.error(describeError(result.error));
          return;
        }
        toast.success(`${member.name} was removed.`);
        setToRemove(null);
        if (result.data.removedSelf) router.push("/");
      } catch {
        toast.error("Couldn't reach the server. Member was not removed.");
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <div className="space-y-6">
      {canManage ? <InviteForm orgSlug={orgSlug} /> : null}

      <Card className="py-0">
        <ul className="divide-y" aria-label="Workspace members">
          {members.map((member) => {
            const isLastAdmin = member.role === "ADMIN" && adminCount <= 1;
            const busy = pendingId === member.membershipId;
            return (
              <li key={member.membershipId} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                <UserAvatar name={member.name} image={member.image} className="size-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {member.name}
                    {member.userId === currentUserId ? <span className="ml-1.5 font-normal text-muted-foreground">(you)</span> : null}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{member.email}</p>
                </div>

                {canManage ? (
                  <div className="flex items-center gap-2">
                    {busy ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Saving" /> : null}
                    <Tooltip open={isLastAdmin ? undefined : false}>
                      <TooltipTrigger asChild>
                        <span>
                          <Select
                            value={member.role}
                            onValueChange={(value) => changeRole(member, value as Role)}
                            disabled={busy || isLastAdmin}
                          >
                            <SelectTrigger size="sm" className="w-28" aria-label={`Role for ${member.name}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ROLES.map((role) => (
                                <SelectItem key={role} value={role}>
                                  {ROLE_LABEL[role]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>{LAST_ADMIN_HINT}</TooltipContent>
                    </Tooltip>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${member.name}`}
                      disabled={busy || isLastAdmin}
                      onClick={() => setToRemove(member)}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </div>
                ) : (
                  <RoleBadge role={member.role} />
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {!canManage ? (
        <p className="text-sm text-muted-foreground">Only admins can invite people, change roles or remove members.</p>
      ) : null}

      <Dialog open={toRemove !== null} onOpenChange={(open) => !open && setToRemove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {toRemove?.name}?</DialogTitle>
            <DialogDescription>
              They lose access to this workspace immediately. Their past activity stays in the audit log.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToRemove(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pendingId !== null}
              onClick={() => toRemove && remove(toRemove)}
            >
              Remove member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InviteForm({ orgSlug }: { orgSlug: string }) {
  const [role, setRole] = useState<"MEMBER" | "VIEWER">("MEMBER");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await inviteMemberAction({ orgSlug, email, role });
        if (!result.ok) {
          setError(describeError(result.error));
          return;
        }
        toast.success(`${email} was added as ${ROLE_LABEL[role].toLowerCase()}.`);
        form.reset();
      } catch {
        setError("Couldn't reach the server. Please try again.");
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserPlusIcon className="size-4" aria-hidden="true" /> Invite a teammate
        </CardTitle>
        <CardDescription>They need a Veloce account with this email. Admins can change roles later.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="invite-email">Email</Label>
            <Input
              id="invite-email"
              name="email"
              type="email"
              required
              placeholder="teammate@company.com"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "invite-error" : undefined}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-role">Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as "MEMBER" | "VIEWER")}>
              <SelectTrigger id="invite-role" className="w-full sm:w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MEMBER">Member</SelectItem>
                <SelectItem value="VIEWER">Viewer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
            Invite
          </Button>
        </form>
        {error ? (
          <p id="invite-error" role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
