import type { Role } from "@/lib/constants";

/**
 * Typed error union returned by every Server Action / REST mutation.
 * The `code` is the discriminant; HTTP statuses are derived from it so the
 * Server Action and curl-able REST surfaces cannot drift apart.
 */
export type ActionError =
  | { code: "UNAUTHENTICATED"; message: string }
  | { code: "FORBIDDEN"; message: string; requiredRole: Role }
  | { code: "NOT_FOUND"; message: string }
  | { code: "VALIDATION"; message: string; fieldErrors: Record<string, string[]> }
  | { code: "CONFLICT"; message: string }
  | { code: "INTERNAL"; message: string };

export type ActionErrorCode = ActionError["code"];

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export const HTTP_STATUS: Record<ActionErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 422,
  CONFLICT: 409,
  INTERNAL: 500,
};

/** Thrown inside guards/handlers; converted to an `ActionResult` by `runAction`. */
export class ActionException extends Error {
  constructor(public readonly error: ActionError) {
    super(error.message);
    this.name = "ActionException";
  }
}

export const unauthenticated = (message = "You need to sign in."): ActionException =>
  new ActionException({ code: "UNAUTHENTICATED", message });

export const forbidden = (requiredRole: Role, message?: string): ActionException =>
  new ActionException({
    code: "FORBIDDEN",
    requiredRole,
    message: message ?? `This action requires the ${requiredRole.toLowerCase()} role or higher.`,
  });

/** Deliberately identical for "does not exist" and "exists but you are not a member". */
export const notFound = (message = "Not found."): ActionException =>
  new ActionException({ code: "NOT_FOUND", message });

export const conflict = (message: string): ActionException =>
  new ActionException({ code: "CONFLICT", message });

export const failure = (error: ActionError): ActionResult<never> => ({ ok: false, error });

/** Human-readable text for toasts and inline form errors. */
export function describeError(error: ActionError): string {
  switch (error.code) {
    case "UNAUTHENTICATED":
      return "Your session has expired. Please sign in again.";
    case "FORBIDDEN":
      return error.message;
    case "VALIDATION": {
      const first = Object.values(error.fieldErrors).flat()[0];
      return first ?? error.message;
    }
    default:
      return error.message;
  }
}
