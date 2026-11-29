import { ZapIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LaunchDemoForm } from "@/components/launch-demo-button";
import { SignInForm } from "@/app/sign-in/sign-in-form";
import { isEmailEnabled, isGithubEnabled } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { safeRedirectPath } from "@/lib/utils";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; verified?: string; reset?: string }>;
}) {
  const { next, error, verified, reset } = await searchParams;

  // Arriving from a verification link signs the user in; don't strand them on the form.
  if (await getSession()) redirect(safeRedirectPath(next, "/"));

  const badLink = error?.toLowerCase() === "invalid_token";
  const notice = reset
    ? "Password updated. Sign in with your new password."
    : verified
      ? "Email confirmed. Sign in to continue."
      : badLink
        ? "That link is invalid or has expired. Sign in and we'll send a fresh one."
        : null;

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <Link href="/" className="mx-auto flex w-fit items-center gap-2 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
            <ZapIcon className="size-4" />
          </span>
          Veloce
        </Link>

        {error === "demo" ? (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Couldn&apos;t start the demo. Please try again.
          </p>
        ) : null}

        {error === "rate" ? (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Too many demo launches from your network. Please try again in an hour.
          </p>
        ) : null}

        <SignInForm
          githubEnabled={isGithubEnabled}
          emailEnabled={isEmailEnabled}
          next={safeRedirectPath(next, "/")}
          notice={notice}
        />

        <div className="space-y-3 border-t pt-6">
          <p className="text-center text-sm text-muted-foreground">Just looking around?</p>
          <LaunchDemoForm />
        </div>
      </div>
    </main>
  );
}
