import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireMembership, requireSession, type OrgContext, type SessionContext } from "@/lib/auth-guard";
import type { Role } from "@/lib/constants";
import { ActionException, failure, type ActionResult } from "@/lib/errors";
import { orgScopedSchema } from "@/lib/zod/schemas";

/**
 * Single pipeline for every mutation, regardless of surface (Server Action or
 * REST route). Pipeline order is the security contract:
 *
 *   1. extract `orgSlug` only                       (cheap, no business data parsed yet)
 *   2. requireMembership(orgSlug, minRole)          → 401 / 404 / 403 BEFORE anything else
 *   3. full Zod parse of the payload                → 422
 *   4. handler: prisma.$transaction + Activity row  (DB writes only reachable past 2)
 *
 * Because step 2 precedes step 3, a VIEWER sending a garbage body to a
 * mutation gets 403, not a validation hint.
 */

export interface ActionDefinition<S extends z.ZodType<{ orgSlug: string }>, R> {
  /** Stable name; also the REST route segment (`/api/orgs/:slug/actions/:name`). */
  name: string;
  /** Minimum role. There is no default on purpose: every action must choose. */
  minRole: Role;
  schema: S;
  // method syntax → bivariant, so concrete definitions fit the registry type
  handler(ctx: OrgContext, input: z.output<S>): Promise<R>;
}

export type AnyActionDefinition = ActionDefinition<z.ZodType<{ orgSlug: string }>, unknown>;

export function defineAction<S extends z.ZodType<{ orgSlug: string }>, R>(
  definition: ActionDefinition<S, R>,
): ActionDefinition<S, R> {
  return definition;
}

/** Same pipeline for read paths (no transaction/audit requirement). */
export function defineQuery<S extends z.ZodType<{ orgSlug: string }>, R>(
  definition: ActionDefinition<S, R>,
): ActionDefinition<S, R> {
  return definition;
}

export async function runAction<S extends z.ZodType<{ orgSlug: string }>, R>(
  definition: ActionDefinition<S, R>,
  raw: unknown,
  options: { revalidate?: boolean } = { revalidate: true },
): Promise<ActionResult<R>> {
  try {
    const scope = orgScopedSchema.safeParse(raw);
    if (!scope.success) return failure(validationError(scope.error));

    const ctx = await requireMembership(scope.data.orgSlug, definition.minRole);

    const parsed = definition.schema.safeParse(raw);
    if (!parsed.success) return failure(validationError(parsed.error));

    const data = await definition.handler(ctx, parsed.data);
    if (options.revalidate) revalidatePath(`/${ctx.organization.slug}`, "layout");
    return { ok: true, data };
  } catch (error) {
    return toFailure(error, definition.name);
  }
}

/**
 * User-level actions (e.g. create workspace) have no target org yet, so the
 * membership guard cannot apply; they still require a session and Zod input.
 */
export interface UserActionDefinition<S extends z.ZodType, R> {
  name: string;
  schema: S;
  handler(ctx: SessionContext, input: z.output<S>): Promise<R>;
}

export function defineUserAction<S extends z.ZodType, R>(
  definition: UserActionDefinition<S, R>,
): UserActionDefinition<S, R> {
  return definition;
}

export async function runUserAction<S extends z.ZodType, R>(
  definition: UserActionDefinition<S, R>,
  raw: unknown,
): Promise<ActionResult<R>> {
  try {
    const ctx = await requireSession();
    const parsed = definition.schema.safeParse(raw);
    if (!parsed.success) return failure(validationError(parsed.error));
    const data = await definition.handler(ctx, parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (error) {
    return toFailure(error, definition.name);
  }
}

function validationError(error: z.ZodError) {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return {
    code: "VALIDATION" as const,
    message: "Some fields are invalid.",
    fieldErrors,
  };
}

function toFailure(error: unknown, name: string): ActionResult<never> {
  if (error instanceof ActionException) return failure(error.error);

  // Duck-typed Prisma known-request errors (avoids importing the generated client here).
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && /^P\d{4}$/.test(code)) {
    if (code === "P2002") return failure({ code: "CONFLICT", message: "That already exists." });
    if (code === "P2025") return failure({ code: "NOT_FOUND", message: "Not found." });
    if (code === "P2034") return failure({ code: "CONFLICT", message: "Please retry — the data changed underneath you." });
  }

  console.error(`[action:${name}] unhandled error`, error);
  return failure({ code: "INTERNAL", message: "Something went wrong. Please try again." });
}
