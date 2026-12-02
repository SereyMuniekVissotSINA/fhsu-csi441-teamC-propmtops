import type { Metadata } from "next";
import { headers } from "next/headers";

import { SetupGuide } from "@/components/setup-guide";
import { appUrl } from "@/lib/app-url";
import { requireSessionPage } from "@/lib/authz";

export const metadata: Metadata = {
  title: "How to Connect with Prompt Ops | PromptOps",
};

// Signed-in only. The proxy already sends anonymous visitors to /login for
// anything under /dashboard; this check keeps the page safe if that ever moves.
//
// Commands name the app instance that issued the reader's key, whether that
// instance is local or deployed.
//
// The reader's OS is guessed here from the user agent rather than in the
// browser after mount, so the first render already shows their commands and
// nothing flips once the page hydrates.
export default async function ConnectPage() {
  await requireSessionPage("/dashboard/connect");
  const userAgent = (await headers()).get("user-agent") ?? "";
  return (
    <main>
      <SetupGuide
        appUrl={await appUrl()}
        initialPlatform={/Windows/i.test(userAgent) ? "windows" : "macos"}
      />
    </main>
  );
}
