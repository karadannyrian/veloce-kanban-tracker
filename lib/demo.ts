import type { PrismaClient } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import type { Role } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { CANONICAL_DEMO_SLUG, DEMO_EMAIL_DOMAIN, seedAcme } from "@/lib/seed/acme";

const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

export function findDemoWorkspaceSlug(userId: string): Promise<string | null> {
  return prisma.membership
    .findFirst({
      where: { userId, organization: { isDemo: true } },
      orderBy: { organization: { createdAt: "desc" } },
      select: { organization: { select: { slug: true } } },
    })
    .then((m) => m?.organization.slug ?? null);
}

/**
 * Zero-friction demo: creates a throw-away demo user (real Better Auth account
 * with a random, never-disclosed password → real session cookie, no special
 * auth bypass) plus a private "Acme Engineering" org seeded with the fixture.
 *
 * Each visitor gets their OWN org, so one recruiter's drag-and-drop never
 * shows up in another's session and "Reset Demo Data" only touches their copy.
 */
export async function launchDemoWorkspace(role: Role): Promise<{ slug: string }> {
  const id = randomHex(5);
  const email = `visitor-${id}@${DEMO_EMAIL_DOMAIN}`;
  const password = randomHex(24);

  // Sets the session cookie via the nextCookies() plugin.
  await auth.api.signUpEmail({ body: { name: "Demo Visitor", email, password } });

  // `isDemo` has `input: false`, so it can only be flipped server-side, here.
  const user = await prisma.user.update({
    where: { email },
    data: { isDemo: true, emailVerified: true },
    select: { id: true, name: true },
  });

  // With email verification on, sign-up doesn't start a session; sign in explicitly (sets the cookie).
  await auth.api.signInEmail({ body: { email, password } });

  const slug = `acme-${id}`;
  try {
    await prisma.$transaction(
      (tx) =>
        seedAcme(tx, {
          organization: { slug },
          visitor: { id: user.id, name: user.name ?? "Demo Visitor", role },
        }),
      { timeout: 30_000, maxWait: 10_000 },
    );
  } catch (error) {
    // Don't leave a half-created demo identity behind.
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    throw error;
  }

  return { slug };
}

/**
 * Keeps the Neon free tier (0.5 GB) from filling up with abandoned demos.
 * Run on a schedule (see README: Cloudflare Cron Trigger or GitHub Action).
 */
export async function pruneStaleDemos(db: PrismaClient, olderThanHours = 24) {
  const cutoff = new Date(Date.now() - olderThanHours * 3_600_000);

  const orgs = await db.organization.findMany({
    where: { isDemo: true, createdAt: { lt: cutoff }, slug: { startsWith: "acme-", not: CANONICAL_DEMO_SLUG } },
    select: { id: true },
  });

  await db.throttle.deleteMany({ where: { windowStart: { lt: cutoff } } });

  for (const { id: organizationId } of orgs) {
    await db.$transaction(async (tx) => {
      await tx.task.deleteMany({ where: { organizationId } });
      await tx.project.deleteMany({ where: { organizationId } });
      await tx.activity.deleteMany({ where: { organizationId } });
      await tx.membership.deleteMany({ where: { organizationId } });
      await tx.organization.delete({ where: { id: organizationId } });
    });
  }

  // Sessions/accounts cascade. Shared mock members and anyone still attached to something are skipped.
  const users = await db.user.deleteMany({
    where: {
      isDemo: true,
      email: { startsWith: "visitor-" },
      createdAt: { lt: cutoff },
      memberships: { none: {} },
      assignedTasks: { none: {} },
    },
  });

  return { organizations: orgs.length, users: users.count };
}
