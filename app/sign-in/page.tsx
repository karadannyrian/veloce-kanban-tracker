import { ZapIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LaunchDemoForm } from "@/components/launch-demo-button";
import { SignInForm } from "@/app/sign-in/sign-in-form";
import { isGithubEnabled } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/utils";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;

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

        <SignInForm githubEnabled={isGithubEnabled} next={safeRedirectPath(next, "/")} />

        <div className="space-y-3 border-t pt-6">
          <p className="text-center text-sm text-muted-foreground">Just looking around?</p>
          <LaunchDemoForm />
        </div>
      </div>
    </main>
  );
}
