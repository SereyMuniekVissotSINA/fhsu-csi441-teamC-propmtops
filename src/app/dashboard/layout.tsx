import Link from "next/link";

import { auth } from "@/auth";
import { AccountMenu } from "@/components/account-menu";
import { NavTabs } from "@/components/nav-tabs";
import { ThemeToggle } from "@/components/theme-toggle";
import { BackendUnavailable } from "@/components/backend-unavailable";
import { isAuthReady } from "@/lib/backend-status";
import type { Surface } from "@/lib/nav";
import { action, container, page } from "@/lib/ui";

import { signOutAction } from "./actions";

// The surfaces this app has, in the order they are worked through: write a
// prompt, see how they relate, see what agents did with them, who on the team
// did what, see what it cost. Listed once here so the bar and any future
// command palette agree.
const surfaces: Surface[] = [
  // The overview, and the workspace switcher that lives on it. The wordmark to
  // the left also points here, but a logo is a convention rather than a
  // signpost: without this entry the bar offered no way back to the page every
  // other surface is reached from, and nothing in it ever read as current.
  { href: "/dashboard", label: "Dashboard" },
  // No "Library & graph" entry. The page still exists at /dashboard/explorer —
  // cross-prompt search and the relationship graph live nowhere else — but it
  // earns its place from a link in context rather than a permanent tab.
  // No "Agent runs" entry: the dashboard shows the latest runs in a card that
  // links to the full log at /dashboard/runs, so a tab here would be a second
  // door to the same room.
  // Members, team keys, and what everyone has been doing.
  { href: "/dashboard/team", label: "Team" },
  // Tokens per day, AI provider, model, and member across the workspace.
  { href: "/dashboard/analytics", label: "Token analytics" },
  // The editor setup guide needs an account (a workspace and an API key), so it
  // lives here rather than on the public landing page.
  { href: "/dashboard/connect", label: "How to connect" },
  // Beside Connect because both are help rather than work, and the two divide
  // cleanly: Connect is the steps for wiring a client, Docs is the reference
  // you come back to — what each page does, the rules, every command.
  { href: "/dashboard/docs", label: "Docs" },
  // Last, because it is where a new account starts rather than where anyone
  // works. `/dashboard` sends a new user here once; after that this link is the
  // only way back, which is why it stays in the bar rather than disappearing
  // once setup is marked done.
  { href: "/dashboard/setup", label: "Setup" },
];

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  // Checked once here rather than in every dashboard page.
  if (!(await isAuthReady())) return <BackendUnavailable what="The dashboard" />;

  // The proxy already guarantees a session on /dashboard; this is only for
  // showing who is signed in.
  const session = await auth();

  return (
    <div className={page}>
      {/* Sticky, so the surface switcher stays reachable down a long run log.
          Blurred rather than opaque to keep the page colour showing through. */}
      <nav className="sticky top-0 z-20 border-b border-zinc-800/70 bg-zinc-950/85 backdrop-blur">
        <div className={`${container} flex h-16 items-center gap-5`}>
          <Link
            href="/dashboard"
            aria-label="Prompt Ops dashboard"
            className="flex shrink-0 items-center gap-2.5"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 font-mono text-xs font-bold text-black">
              &gt;_
            </div>
            {/* The wordmark is the first thing to give up its width when the
                bar gets tight — the surface links are what people came for. */}
            <span className="hidden font-semibold tracking-tight sm:inline">PromptOps</span>
          </Link>

          <NavTabs surfaces={surfaces} />

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ThemeToggle />
            {session?.user ? (
              <AccountMenu
                name={session.user.name ?? null}
                email={session.user.email ?? null}
                signOutAction={signOutAction}
              />
            ) : (
              <form action={signOutAction}>
                <button className={action} type="submit">
                  Sign out
                </button>
              </form>
            )}
          </div>
        </div>
      </nav>

      {children}
    </div>
  );
}
