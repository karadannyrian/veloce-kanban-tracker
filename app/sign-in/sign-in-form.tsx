"use client";

import { GithubIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function SignInForm({
  githubEnabled,
  emailEnabled,
  next,
  notice,
}: {
  githubEnabled: boolean;
  emailEnabled: boolean;
  next: string;
  notice?: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when we are waiting for the user to confirm their address.
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();

    setPending(true);
    setError(null);
    try {
      const { error: authError } =
        mode === "sign-in"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({
              email,
              password,
              name: name || email.split("@")[0] || "New user",
              callbackURL: "/sign-in?verified=1",
            });
      if (authError) {
        if (authError.status === 403) {
          // Email not verified yet; the server has already mailed a fresh link (sendOnSignIn).
          setVerifyEmail(email);
          return;
        }
        setError(authError.message ?? "Something went wrong. Please try again.");
        return;
      }
      if (mode === "sign-up" && emailEnabled) {
        setVerifyEmail(email);
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  async function github() {
    setError(null);
    const { error: authError } = await authClient.signIn.social({ provider: "github", callbackURL: next });
    if (authError) setError(authError.message ?? "GitHub sign-in failed.");
  }

  async function resend() {
    if (!verifyEmail) return;
    setResent(false);
    const { error: sendError } = await authClient.sendVerificationEmail({
      email: verifyEmail,
      callbackURL: "/sign-in?verified=1",
    });
    if (sendError) setError(sendError.message ?? "Couldn't send the email. Try again in a bit.");
    else setResent(true);
  }

  const isSignUp = mode === "sign-up";

  if (verifyEmail) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Check your email</CardTitle>
          <CardDescription>
            We sent a confirmation link to <span className="font-medium text-foreground">{verifyEmail}</span>. Open it to
            finish signing in. The link works for one hour.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {resent ? (
            <p role="status" className="text-sm text-muted-foreground">
              Sent again. It can take a minute; check spam too.
            </p>
          ) : null}
          <Button type="button" variant="outline" className="w-full" onClick={resend}>
            Resend email
          </Button>
          <Button
            type="button"
            variant="link"
            className="h-auto w-full p-0 text-sm"
            onClick={() => {
              setVerifyEmail(null);
              setError(null);
              setResent(false);
            }}
          >
            Back to sign in
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{isSignUp ? "Create your account" : "Welcome back"}</CardTitle>
        <CardDescription>{isSignUp ? "Start your own workspace in seconds." : "Sign in to your workspace."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {notice ? (
          <p role="status" className="rounded-md border bg-muted px-3 py-2 text-sm">
            {notice}
          </p>
        ) : null}
        {githubEnabled ? (
          <>
            <Button type="button" variant="outline" className="w-full" onClick={github}>
              <GithubIcon aria-hidden="true" /> Continue with GitHub
            </Button>
            <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
              <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
            </div>
          </>
        ) : null}

        <form onSubmit={onSubmit} className="space-y-4" noValidate={false}>
          {isSignUp ? (
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" autoComplete="name" required minLength={2} />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              {emailEnabled && !isSignUp ? (
                <Link
                  href="/forgot-password"
                  className="rounded-sm text-xs text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Forgot password?
                </Link>
              ) : null}
            </div>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              required
              minLength={8}
            />
            {isSignUp ? <p className="text-xs text-muted-foreground">At least 8 characters.</p> : null}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
            {isSignUp ? "Create account" : "Sign in"}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {isSignUp ? "Already have an account?" : "New to Veloce?"}{" "}
          <button
            type="button"
            className="font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => {
              setMode(isSignUp ? "sign-in" : "sign-up");
              setError(null);
            }}
          >
            {isSignUp ? "Sign in" : "Create an account"}
          </button>
        </p>
      </CardContent>
    </Card>
  );
}
