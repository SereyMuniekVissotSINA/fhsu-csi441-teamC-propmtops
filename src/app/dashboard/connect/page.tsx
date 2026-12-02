import type { Metadata } from "next";
import { headers } from "next/headers";

import { SetupGuide } from "@/components/setup-guide";
import { requireSessionPage } from "@/lib/authz";
import { publicAppUrl } from "@/lib/public-url";

export const metadata: Metadata = {
  title: "How to Connect with Prompt Ops | PromptOps",
};

// Signed-in only. The proxy already sends anonymous visitors to /login for
// anything under /dashboard; this check keeps the page safe if that ever moves.
//
// Every command names the deployed app (`publicAppUrl`), not the address this
// page was served from, so the guide reads the same on a laptop as on Vercel.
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
        appUrl={publicAppUrl()}
        initialPlatform={/Windows/i.test(userAgent) ? "windows" : "macos"}
      />
    </main>
  );
}
