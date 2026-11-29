import { NextResponse, type NextRequest } from "next/server";
import { runAction } from "@/lib/actions/define";
import { resetDemo } from "@/lib/actions/demo";
import { HTTP_STATUS } from "@/lib/errors";
import { hasCrossOriginViolation } from "@/lib/request-guard";

export const dynamic = "force-dynamic";

/** POST /api/demo/reset  { "orgSlug": "acme-xxxxx" } — same pipeline as the Server Action. */
export async function POST(req: NextRequest) {
  if (hasCrossOriginViolation(req)) {
    return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Cross-origin request blocked." } }, { status: 403 });
  }
  const body: unknown = await req.json().catch(() => ({}));
  const result = await runAction(resetDemo, body);
  return NextResponse.json(result, { status: result.ok ? 200 : HTTP_STATUS[result.error.code] });
}
