import { ZapIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResetPasswordForm } from "@/app/reset-password/reset-password-form";
import { isEmailEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  if (!isEmailEnabled) notFound();
  const { token, error } = await searchParams;

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <Link href="/" className="mx-auto flex w-fit items-center gap-2 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
            <ZapIcon className="size-4" />
          </span>
          Veloce
        </Link>
        <ResetPasswordForm token={error || !token ? null : token} />
      </div>
    </main>
  );
}
