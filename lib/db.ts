import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";

/**
 * Prisma client on Neon's serverless driver (WebSocket pool → supports the
 * interactive `$transaction()` calls the audit log depends on).
 *
 * - `DATABASE_URL` must be Neon's *pooled* connection string.
 * - Node 22+ ships a global `WebSocket`, which the Neon driver picks up.
 * - Cloudflare Workers forbid sharing I/O objects across requests. If you see
 *   "Cannot perform I/O on behalf of a different request" on Workers, replace
 *   the singleton below with a per-request `createPrismaClient()` (see README).
 */
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  }
  const adapter = new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { __veloce_prisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.__veloce_prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__veloce_prisma = prisma;
}

/** Interactive-transaction client type, used by every audit-writing helper. */
export type Tx = Prisma.TransactionClient;
