import type { Metadata } from "next";

import { SetupGuide } from "@/components/setup-guide";
import { requireSessionPage } from "@/lib/authz";

export const metadata: Metadata = {
  title: "How to Connect with Prompt Ops | PromptOps",
};

// Signed-in only. The proxy already sends anonymous visitors to /login for
// anything under /dashboard; this check keeps the page safe if that ever moves.
export default async function ConnectPage() {
  await requireSessionPage("/dashboard/connect");
  return (
    <main>
      <SetupGuide />
    </main>
  );
}
