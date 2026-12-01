import type { Metadata } from "next";

import { SetupGuide } from "@/components/setup-guide";
import { appUrl } from "@/lib/app-url";
import { requireSessionPage } from "@/lib/authz";

export const metadata: Metadata = {
  title: "How to Connect with Prompt Ops | PromptOps",
};

// Signed-in only. The proxy already sends anonymous visitors to /login for
// anything under /dashboard; this check keeps the page safe if that ever moves.
//
// The guide is handed this app's own origin rather than assuming one. Read on a
// deployment, every command and the MCP config now name that host, so a key
// minted here is used against the instance that issued it — the page used to
// print `http://localhost:3000` regardless, which made a working deployment
// look like it was receiving nothing.
export default async function ConnectPage() {
  await requireSessionPage("/dashboard/connect");
  return (
    <main>
      <SetupGuide appUrl={await appUrl()} />
    </main>
  );
}
