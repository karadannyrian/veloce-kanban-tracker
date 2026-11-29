import type { ZodType } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";
import { ACTIVITY_SCHEMAS, type ActivityPayload } from "@/lib/zod/activity";

export type WriteActivityArgs = {
  organizationId: string;
  actorId: string;
  /** Only the seed fixture sets this; real mutations use the DB default (now). */
  createdAt?: Date;
} & ActivityPayload;

/** Validates metadata against its Zod schema and shapes a row for insert. */
export function buildActivityData(args: WriteActivityArgs): Prisma.ActivityCreateManyInput {
  const schema = ACTIVITY_SCHEMAS[args.action] as ZodType;
  const metadata = schema.parse(args.metadata) as Prisma.InputJsonValue;
  return {
    organizationId: args.organizationId,
    actorId: args.actorId,
    action: args.action,
    metadata,
    ...(args.createdAt ? { createdAt: args.createdAt } : {}),
  };
}

/**
 * Appends an audit row. Requires a transaction client (`Tx`) rather than the
 * global `prisma`, so the type system itself forces every Activity write to
 * live inside the same `prisma.$transaction()` as the mutation it describes.
 */
export async function writeActivity(tx: Tx, args: WriteActivityArgs): Promise<void> {
  await tx.activity.create({ data: buildActivityData(args) });
}
