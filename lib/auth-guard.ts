import { cache } from "react";
import { notFound as nextNotFound, redirect } from "next/navigation";
import type { Role } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { ActionException, forbidden, notFound, unauthenticated } from "@/lib/errors";
import { hasRole } from "@/lib/permissions";
import { getSession } from "@/lib/session";

/**
 * THE tenant-isolation choke point.
 *
 * Every Server Action, REST mutation, and page goes through `requireMembership`.
 * Order of checks (matches the product spec):
 *   1. resolve the caller's session            → 401 UNAUTHENTICATED
 *   2. load THEIR membership for the target org → 404 NOT_FOUND
 *   3. assert the required role                 → 403 FORBIDDEN
 *
 * Step 2 returns the same 404 for "org doesn't exist" and "org exists but you
 * aren't in it", so the endpoint is not an oracle for enumerating tenants.
 * Callers must still scope every query with `where: { organizationId }`
 * using the id returned here (never an id taken from user input).
 */

export interface OrgContext {
  user: { id: string; name: string | null; email: string; isDemo: boolean };
  organization: { id: string; slug: string; name: string; isDemo: boolean };
  role: Role;
  membershipId: string;
}

export interface SessionContext {
  user: { id: string; name: string | null; email: string; isDemo: boolean };
}

export async function requireSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) throw unauthenticated();
  return {
    user: {
      id: session.user.id,
      name: session.user.name ?? null,
      email: session.user.email,
      isDemo: Boolean((session.user as { isDemo?: boolean | null }).isDemo),
    },
  };
}

export async function requireMembership(orgSlug: string, minRole: Role = "VIEWER"): Promise<OrgContext> {
  const { user } = await requireSession();

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id, organization: { slug: orgSlug } },
    select: {
      id: true,
      role: true,
      organization: { select: { id: true, slug: true, name: true, isDemo: true } },
    },
  });

  if (!membership) throw notFound("Workspace not found.");
  if (!hasRole(membership.role, minRole)) throw forbidden(minRole);

  return {
    user,
    organization: membership.organization,
    role: membership.role,
    membershipId: membership.id,
  };
}

/**
 * Page-level variant: converts guard failures into Next.js navigation
 * (sign-in redirect / 404 page). Layouts do not re-run on client navigation in
 * the App Router, so every page calls this itself instead of trusting a layout.
 */
export const requirePageMembership = cache(
  async (orgSlug: string, minRole: Role = "VIEWER"): Promise<OrgContext> => {
    try {
      return await requireMembership(orgSlug, minRole);
    } catch (error) {
      if (error instanceof ActionException) {
        if (error.error.code === "UNAUTHENTICATED") redirect(`/sign-in?next=${encodeURIComponent(`/${orgSlug}`)}`);
        if (error.error.code === "NOT_FOUND") nextNotFound();
      }
      throw error;
    }
  },
);

/** Like `requirePageMembership` but lets the page render a "no access" state for FORBIDDEN. */
export async function getPageMembershipOrNull(orgSlug: string, minRole: Role): Promise<OrgContext | null> {
  try {
    return await requirePageMembership(orgSlug, minRole);
  } catch (error) {
    if (error instanceof ActionException && error.error.code === "FORBIDDEN") return null;
    throw error;
  }
}

export async function requirePageSession(): Promise<SessionContext> {
  try {
    return await requireSession();
  } catch (error) {
    if (error instanceof ActionException && error.error.code === "UNAUTHENTICATED") redirect("/sign-in");
    throw error;
  }
}
