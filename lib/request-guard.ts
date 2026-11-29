/**
 * CSRF hardening for cookie-authenticated REST endpoints. Browsers always send
 * `Origin` on cross-site POSTs, so a mismatching Origin is rejected. Non-browser
 * clients (curl, scripts) send none and are still gated by the session cookie.
 * Server Actions get an equivalent check from Next.js itself.
 */
export function hasCrossOriginViolation(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export function appUrl(path: string, req: { nextUrl: { origin: string } }): URL {
  return new URL(path, process.env.BETTER_AUTH_URL ?? req.nextUrl.origin);
}
