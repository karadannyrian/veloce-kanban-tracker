import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";
import { emailEnabled, sendPasswordResetEmail, sendVerificationEmail } from "@/lib/email";
import { clientIpHeaders } from "@/lib/rate-limit";
import { DEMO_EMAIL_DOMAIN } from "@/lib/seed/acme";

const githubConfigured = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);

// On Vercel, the platform exposes the deployment's own hostnames. Trusting them means a missing or
// stale BETTER_AUTH_URL can't cause "403 invalid origin" on the production domain or preview URLs.
const vercelOrigins = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

// On Vercel, never let a leftover localhost value win: links in emails would point at the developer's machine.
const configuredURL = process.env.BETTER_AUTH_URL;
const isLocalURL = configuredURL ? /^https?:\/\/(localhost|127\.0\.0\.1)/.test(configuredURL) : false;
const baseURL = configuredURL && !(process.env.VERCEL && isLocalURL) ? configuredURL : vercelOrigins[0];

export const auth = betterAuth({
  baseURL,
  trustedOrigins: [...new Set([baseURL, ...vercelOrigins].filter((o): o is string => Boolean(o)))],
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    // Only enforced when an email provider is configured; otherwise sign-in would be impossible.
    requireEmailVerification: emailEnabled,
    resetPasswordTokenExpiresIn: 60 * 60,
    ...(emailEnabled
      ? {
          sendResetPassword: async ({ user, url }: { user: { email: string; name?: string | null }; url: string }) => {
            sendPasswordResetEmail(user.email, user.name, url);
          },
        }
      : {}),
  },

  ...(emailEnabled
    ? {
        emailVerification: {
          sendOnSignUp: true,
          sendOnSignIn: true, // an unverified sign-in attempt gets a fresh link
          autoSignInAfterVerification: true,
          expiresIn: 60 * 60,
          sendVerificationEmail: async ({ user, url }: { user: { email: string; name?: string | null }; url: string }) => {
            // Throwaway demo identities have no real inbox: never mail (and bounce) them.
            if (user.email.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) return;
            sendVerificationEmail(user.email, user.name, url);
          },
        },
      }
    : {}),

  // Stored in Postgres (RateLimit table): in-memory counters don't survive serverless instances.
  // Active in production; the stricter rules cap sign-up floods and email bombing.
  rateLimit: {
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-up/email": { window: 3600, max: 5 },
      "/sign-in/email": { window: 60, max: 8 },
      "/request-password-reset": { window: 3600, max: 5 },
      "/forget-password": { window: 3600, max: 5 },
      "/send-verification-email": { window: 3600, max: 5 },
    },
  },
  advanced: { ipAddress: { ipAddressHeaders: clientIpHeaders() } },

  socialProviders: githubConfigured
    ? {
        github: {
          clientId: process.env.GITHUB_CLIENT_ID as string,
          clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
        },
      }
    : {},

  user: {
    additionalFields: {
      // `input: false` → clients can never set this flag via sign-up payloads.
      // Only server code (lib/demo.ts) flips it.
      isDemo: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },

  // Must be last: lets Server Actions / Route Handlers set the session cookie.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export const isGithubEnabled = githubConfigured;
export const isEmailEnabled = emailEnabled;
