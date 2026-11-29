import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">We couldn&apos;t find that page</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        It may not exist, or it belongs to a workspace you aren&apos;t a member of.
      </p>
      <Button asChild>
        <Link href="/">Back to Veloce</Link>
      </Button>
    </main>
  );
}
