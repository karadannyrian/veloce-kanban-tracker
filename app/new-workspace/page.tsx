import type { Metadata } from "next";
import { requirePageSession } from "@/lib/auth-guard";
import { NewWorkspaceForm } from "@/app/new-workspace/new-workspace-form";

export const metadata: Metadata = { title: "New workspace" };

export default async function NewWorkspacePage() {
  await requirePageSession();
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center p-4">
      <NewWorkspaceForm />
    </main>
  );
}
