/**
 * In-memory stand-in for `@/lib/db` (aliased in vitest.config.ts).
 *
 * `membership.findFirst` evaluates the SAME filter shape `requireMembership`
 * sends in production (`userId` + `organization.slug`), so the tenant-isolation
 * tests exercise the real guard against realistic data instead of a canned reply.
 * `$transaction` is a tripwire: reaching it means the guard let the request through.
 */

export interface MockMembership {
  id: string;
  userId: string;
  role: "ADMIN" | "MEMBER" | "VIEWER";
  organization: { id: string; slug: string; name: string; isDemo: boolean };
}

export const mockDb = {
  memberships: [] as MockMembership[],
  /** How many times application code reached `prisma.$transaction` (= passed the guard). */
  transactionCalls: 0,
  reset() {
    this.memberships = [];
    this.transactionCalls = 0;
  },
};

interface FindFirstArgs {
  where: { userId: string; organization: { slug: string } };
}

export const prisma = {
  membership: {
    async findFirst({ where }: FindFirstArgs) {
      return (
        mockDb.memberships.find((m) => m.userId === where.userId && m.organization.slug === where.organization.slug) ?? null
      );
    },
  },
  async $transaction(): Promise<never> {
    mockDb.transactionCalls += 1;
    throw new Error("DB_REACHED");
  },
};

export type Tx = unknown;
