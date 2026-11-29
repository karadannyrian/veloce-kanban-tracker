import "dotenv/config";
import { prisma } from "@/lib/db";
import { CANONICAL_DEMO_SLUG, DEMO_EMAIL_DOMAIN, seedAcme } from "@/lib/seed/acme";

/**
 * Idempotent seed. Safe to run repeatedly — it rebuilds the demo org from the
 * fixture. The same `seedAcme` powers the in-app "Reset Demo Data" button.
 *
 *   pnpm db:seed                       # seeds "acme-engineering"
 *   pnpm db:seed -- --slug=acme-qa     # parameterised slug
 */
function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

async function main() {
  const slug = argValue("slug") ?? process.env.SEED_ORG_SLUG ?? CANONICAL_DEMO_SLUG;

  // A credential-less visitor so the canonical org has the full 4-person roster
  // and the same 12-task fixture a live demo gets.
  const email = `canonical-visitor@${DEMO_EMAIL_DOMAIN}`;
  const visitor = await prisma.user.upsert({
    where: { email },
    update: { isDemo: true },
    create: { email, name: "Demo Visitor", isDemo: true, emailVerified: true },
    select: { id: true, name: true },
  });

  const result = await prisma.$transaction(
    (tx) =>
      seedAcme(tx, {
        organization: { slug },
        visitor: { id: visitor.id, name: visitor.name ?? "Demo Visitor", role: "ADMIN" },
      }),
    { timeout: 30_000, maxWait: 10_000 },
  );

  console.log(`Seeded "${slug}" (${result.taskCount} tasks, org id ${result.organizationId}).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
