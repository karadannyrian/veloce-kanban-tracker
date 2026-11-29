import { NextResponse, type NextRequest } from "next/server";
import { findDemoWorkspaceSlug, launchDemoWorkspace } from "@/lib/demo";
import { clientIp, takeToken } from "@/lib/rate-limit";
import { appUrl, hasCrossOriginViolation } from "@/lib/request-guard";
import { getSession } from "@/lib/session";
import { roleSchema } from "@/lib/zod/schemas";

export const dynamic = "force-dynamic";

/**
 * POST /api/demo/launch  (form field or JSON `role`: ADMIN | MEMBER | VIEWER, default ADMIN)
 * Creates (or reuses) a demo user + a private seeded "Acme Engineering" org and
 * signs the visitor in. Form posts get a 303 redirect; JSON clients get `{ redirectTo }`.
 */
export async function POST(req: NextRequest) {
  if (hasCrossOriginViolation(req)) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }

  const wantsJson = (req.headers.get("content-type") ?? "").includes("application/json");
  const respond = (path: string) =>
    wantsJson ? NextResponse.json({ redirectTo: path }) : NextResponse.redirect(appUrl(path, req), 303);

  // Never clobber a real user's session with a demo one.
  const session = await getSession();
  if (session && !(session.user as { isDemo?: boolean | null }).isDemo) return respond("/");

  // Reuse: a returning demo visitor goes back to their own workspace.
  if (session) {
    const existing = await findDemoWorkspaceSlug(session.user.id);
    if (existing) return respond(`/${existing}`);
  }

  // Each new demo creates a user + a seeded org, so cap it per IP (returning visitors above are exempt).
  const { ok } = await takeToken(`demo-launch:${clientIp(req.headers)}`, 5, 3600);
  if (!ok) {
    return wantsJson
      ? NextResponse.json({ error: "Too many demo launches from your network. Try again in an hour." }, { status: 429 })
      : NextResponse.redirect(appUrl("/sign-in?error=rate", req), 303);
  }

  let roleInput: unknown;
  try {
    roleInput = wantsJson ? ((await req.json()) as { role?: unknown } | null)?.role : (await req.formData()).get("role");
  } catch {
    roleInput = undefined;
  }
  const role = roleSchema.catch("ADMIN").parse(roleInput);

  try {
    const { slug } = await launchDemoWorkspace(role);
    return respond(`/${slug}`);
  } catch (error) {
    console.error("[demo.launch] failed", error);
    return wantsJson
      ? NextResponse.json({ error: "Couldn't start the demo. Please try again." }, { status: 500 })
      : NextResponse.redirect(appUrl("/sign-in?error=demo", req), 303);
  }
}
