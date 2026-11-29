import { NextResponse, type NextRequest } from "next/server";
import { runAction } from "@/lib/actions/define";
import { findAction } from "@/lib/actions/registry";
import { HTTP_STATUS } from "@/lib/errors";
import { hasCrossOriginViolation } from "@/lib/request-guard";

/**
 * curl-able mirror of every org-scoped Server Action.
 *
 *   curl -X POST -b cookies.txt -H 'content-type: application/json' \
 *     -d '{"taskId":"…","toStatus":"DONE"}' \
 *     https://veloce.example/api/orgs/acme-engineering/actions/task.move
 *
 * It runs the exact same `runAction` pipeline, so a VIEWER gets HTTP 403 here
 * for the same reason the Server Action returns FORBIDDEN.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orgSlug: string; name: string }> },
) {
  if (hasCrossOriginViolation(req)) {
    return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Cross-origin request blocked." } }, { status: 403 });
  }
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "Send application/json.", fieldErrors: {} } },
      { status: 415 },
    );
  }

  const { orgSlug, name } = await params;
  const definition = findAction(name);
  if (!definition) {
    return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Unknown action." } }, { status: 404 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const payload = typeof body === "object" && body !== null && !Array.isArray(body) ? body : {};

  // The path segment wins over any `orgSlug` in the body.
  const result = await runAction(definition, { ...payload, orgSlug });
  return NextResponse.json(result, { status: result.ok ? 200 : HTTP_STATUS[result.error.code] });
}
