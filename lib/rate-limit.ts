import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

/**
 * Best-effort client IP. Only trust headers the hosting platform controls:
 * Vercel overwrites x-forwarded-for; Cloudflare sets cf-connecting-ip. Trusting
 * cf-connecting-ip on Vercel would let anyone spoof it and dodge the limiter.
 */
export function clientIpHeaders(): string[] {
  return process.env.VERCEL ? ["x-forwarded-for"] : ["cf-connecting-ip", "x-forwarded-for"];
}

export function clientIp(headers: Headers): string {
  for (const name of clientIpHeaders()) {
    const value = headers.get(name)?.split(",")[0]?.trim();
    if (value) return value;
  }
  return "unknown";
}

/**
 * Atomic fixed-window counter in Postgres (one statement, safe under concurrency).
 * Fails open: if the table is missing or the DB hiccups we log and allow, so a
 * limiter problem can never take the product down.
 */
export async function takeToken(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean }> {
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
      INSERT INTO "Throttle" ("key", "count", "windowStart")
      VALUES (${key}, 1, now())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "Throttle"."windowStart" < now() - (${windowSeconds}::int * interval '1 second')
                       THEN 1 ELSE "Throttle"."count" + 1 END,
        "windowStart" = CASE WHEN "Throttle"."windowStart" < now() - (${windowSeconds}::int * interval '1 second')
                             THEN now() ELSE "Throttle"."windowStart" END
      RETURNING "count"
    `);
    return { ok: Number(rows[0]?.count ?? 1) <= limit };
  } catch (error) {
    console.error("[rate-limit] failing open", error);
    return { ok: true };
  }
}
