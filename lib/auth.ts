import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";

const githubConfigured = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);

const vercelOrigins = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

const baseURL = process.env.BETTER_AUTH_URL ?? vercelOrigins[0];

export const auth = betterAuth({
  baseURL,
  trustedOrigins: [...new Set([baseURL, ...vercelOrigins].filter((o): o is string => Boolean(o)))],
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },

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