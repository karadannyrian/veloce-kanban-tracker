import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BoardFilters } from "@/components/board/board-filters";
import { Board } from "@/components/board/board";
import { Badge } from "@/components/ui/badge";
import { requirePageMembership } from "@/lib/auth-guard";
import { getBoardTasks, getMembers, getProject } from "@/lib/data";
import { parseBoardFilters } from "@/lib/zod/schemas";

export const metadata: Metadata = { title: "Board" };

export default async function ProjectBoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ orgSlug, projectId }, rawFilters] = await Promise.all([params, searchParams]);
  const ctx = await requirePageMembership(orgSlug);

  // IDOR guard: the project is looked up WITH the caller's organizationId, so an id
  // that belongs to another tenant is indistinguishable from one that doesn't exist.
  const project = await getProject(ctx.organization.id, projectId);
  if (!project) notFound();

  const filters = parseBoardFilters(rawFilters);
  const [tasks, members] = await Promise.all([
    getBoardTasks(ctx.organization.id, project.id, filters),
    getMembers(ctx.organization.id),
  ]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="space-y-1">
        <Link
          href={`/${orgSlug}`}
          className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <ArrowLeftIcon className="size-3.5" aria-hidden="true" /> Projects
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
          {project.archived ? <Badge variant="outline">Archived</Badge> : null}
        </div>
      </div>

      <Board
        orgSlug={orgSlug}
        projectId={project.id}
        tasks={tasks}
        members={members}
        role={ctx.role}
        userId={ctx.user.id}
        archived={project.archived}
        hasFilters={Object.keys(filters).length > 0}
        filters={<BoardFilters members={members} />}
      />
    </div>
  );
}
