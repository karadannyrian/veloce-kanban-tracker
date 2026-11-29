import { DatabaseIcon, GripIcon, HistoryIcon, ShieldCheckIcon, ZapIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LaunchDemoForm } from "@/components/launch-demo-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getUserOrganizations } from "@/lib/data";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: DatabaseIcon,
    title: "Tenant isolation, server-side",
    body: "Every query is scoped by an organization id that comes from a verified membership — never from the URL. Another tenant's ids return 404.",
  },
  {
    icon: ShieldCheckIcon,
    title: "RBAC on every mutation",
    body: "One guard (requireMembership) runs before any DB write. Viewers get a 403 from the Server Action and from the REST mirror alike.",
  },
  {
    icon: GripIcon,
    title: "Optimistic drag-and-drop",
    body: "Cards move instantly with useOptimistic and snap back with a toast if the server rejects the move. Fully keyboard and touch accessible.",
  },
  {
    icon: HistoryIcon,
    title: "Transactional audit log",
    body: "Each mutation writes its Activity row inside the same prisma.$transaction(), so the log can never disagree with the data.",
  },
];

export default async function LandingPage() {
  const session = await getSession();
  if (session) {
    const orgs = await getUserOrganizations(session.user.id);
    const target = orgs.find((o) => o.isDemo) ?? orgs[0];
    redirect(target ? `/${target.slug}` : "/new-workspace");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 items-center justify-between border-b px-4 sm:px-8">
        <span className="flex items-center gap-2 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
            <ZapIcon className="size-4" />
          </span>
          Veloce
        </span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </div>
      </header>

      <main id="main" className="flex-1">
        <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 pt-20 pb-14 text-center sm:pt-28">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Projects that move at the speed of your team.
          </h1>
          <p className="max-w-xl text-lg text-balance text-muted-foreground">
            Veloce is a multi-tenant Kanban tracker built to be audited: real tenant isolation, role-based access, optimistic
            UI with rollback, and an audit trail you can trust.
          </p>
          <LaunchDemoForm />
          <p className="text-xs text-muted-foreground">No sign-up. You get a private sandbox with seeded data.</p>
        </section>

        <section aria-labelledby="features" className="mx-auto grid max-w-5xl gap-4 px-4 pb-20 sm:grid-cols-2">
          <h2 id="features" className="sr-only">
            What this demo shows
          </h2>
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border bg-card p-5 shadow-sm">
              <Icon className="mb-3 size-5 text-muted-foreground" aria-hidden="true" />
              <h3 className="mb-1 font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t px-4 py-5 text-center text-xs text-muted-foreground">
        Next.js · Better Auth · Prisma · Neon · shadcn/ui · dnd-kit
      </footer>
    </div>
  );
}
