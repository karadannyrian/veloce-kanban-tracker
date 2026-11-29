import { prisma } from "@/lib/db";
import { forbidden } from "@/lib/errors";
import { seedAcme } from "@/lib/seed/acme";
import { resetDemoSchema } from "@/lib/zod/schemas";
import { defineAction } from "@/lib/actions/define";

/**
 * Wipes and re-seeds the demo org inside ONE transaction. Any role may reset
 * (per the RBAC matrix) — it's a sandbox. Safety comes from three rules:
 *  - only orgs flagged `isDemo` can be reset (real workspaces → 403),
 *  - the caller's own membership/role is preserved (a VIEWER can't reset their way to ADMIN),
 *  - `seedAcme` itself refuses to touch a non-demo org.
 */
export const resetDemo = defineAction({
  name: "demo.reset",
  minRole: "VIEWER",
  schema: resetDemoSchema,
  async handler(ctx) {
    const { organization, user, role } = ctx;
    if (!organization.isDemo) throw forbidden("ADMIN", "Only demo workspaces can be reset.");

    return prisma.$transaction(
      (tx) =>
        seedAcme(tx, {
          organization: { slug: organization.slug },
          visitor: { id: user.id, name: user.name ?? "Demo Visitor", role },
          resetBy: { actorId: user.id },
        }),
      { timeout: 30_000, maxWait: 10_000 },
    );
  },
});
