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

/**
 * Absolute URL for redirects, built from the origin the browser actually used
 * (forwarded headers behind Vercel/Cloudflare), never from an env var: a stale
 * or localhost BETTER_AUTH_URL must not be able to bounce visitors off-site.
 */
export function appUrl(
  path: string,
  req: { headers: Headers; nextUrl: { origin: string; protocol: string } },
): URL {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return new URL(path, req.nextUrl.origin);
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? req.nextUrl.protocol.replace(":", "");
  return new URL(path, `${proto}://${host}`);
}
