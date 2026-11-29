import { ArchiveIcon, FolderKanbanIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CreateProjectButton, ProjectMenu } from "@/components/project-controls";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageMembership } from "@/lib/auth-guard";
import { getProjects } from "@/lib/data";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Projects" };

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ archived?: string }>;
}) {
  const [{ orgSlug }, { archived }] = await Promise.all([params, searchParams]);
  const ctx = await requirePageMembership(orgSlug);
  const isAdmin = can(ctx.role, "project:write");
  const showArchived = isAdmin && archived === "1";

  const projects = await getProjects(ctx.organization.id, { includeArchived: showArchived });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">{ctx.organization.name}</p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin ? (
            <Button asChild variant="outline" size="sm">
              <Link href={showArchived ? `/${orgSlug}` : `/${orgSlug}?archived=1`} scroll={false}>
                <ArchiveIcon aria-hidden="true" />
                {showArchived ? "Hide archived" : "Show archived"}
              </Link>
            </Button>
          ) : null}
          <CreateProjectButton orgSlug={orgSlug} canCreate={isAdmin} />
        </div>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanbanIcon}
          title="No projects yet"
          description={
            isAdmin
              ? "Create your first project to start organizing tasks on a Kanban board."
              : "An admin hasn't created any projects in this workspace yet."
          }
        >
          <CreateProjectButton orgSlug={orgSlug} canCreate={isAdmin} />
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const percent = project.total === 0 ? 0 : Math.round((project.done / project.total) * 100);
            return (
              <li key={project.id}>
                <Card className="relative h-full transition-shadow hover:shadow-md">
                  <CardHeader className="flex-row items-start justify-between gap-2">
                    <CardTitle className="text-base">
                      <Link
                        href={`/${orgSlug}/projects/${project.id}`}
                        className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        {project.name}
                      </Link>
                    </CardTitle>
                    {/* z-10 lifts the menu above the stretched card link */}
                    {isAdmin ? (
                      <div className="relative z-10 -mt-1 -mr-2">
                        <ProjectMenu orgSlug={orgSlug} projectId={project.id} name={project.name} archived={project.archived} />
                      </div>
                    ) : null}
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span>
                        {project.done} of {project.total} tasks done
                      </span>
                      {project.archived ? <Badge variant="outline">Archived</Badge> : null}
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${project.name} completion`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
