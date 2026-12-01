import Link from "next/link";

import { auth } from "@/auth";
import { AccountMenu } from "@/components/account-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { BackendUnavailable } from "@/components/backend-unavailable";
import { isAuthReady } from "@/lib/backend-status";
import { action, container, page, tabBar, tabItem } from "@/lib/ui";

import { signOutAction } from "./actions";

// The surfaces this app has, in the order they are worked through: write a
// prompt, see how they relate, see what agents did with them, who on the team
// did what, see what it cost. Listed once here so the bar and any future
// command palette agree.
const surfaces = [
  { href: "/dashboard/explorer", label: "Library & graph" },
  // Runs are their own page rather than part of a workspace's prompt listing:
  // they belong to the project on someone's disk, not to a prompt. Linked here
  // because `pops push` is otherwise the only way to find out the page exists.
  { href: "/dashboard/runs", label: "Agent runs" },
  // Members, team keys, and what everyone has been doing.
  { href: "/dashboard/team", label: "Team" },
  // Tokens per day, AI provider, model, and member across the workspace.
  { href: "/dashboard/analytics", label: "Token analytics" },
  // The editor setup guide needs an account (a workspace and an API key), so it
  // lives here rather than on the public landing page.
  { href: "/dashboard/connect", label: "How to connect" },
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
        <div className={`${container} flex h-16 items-center gap-7`}>
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 font-mono text-xs font-bold text-black">
              &gt;_
            </div>
            <span className="font-semibold tracking-tight">PromptOps</span>
          </Link>

          <div className={tabBar}>
            {surfaces.map((surface) => (
              <Link key={surface.href} href={surface.href} className={tabItem}>
                {surface.label}
              </Link>
            ))}
          </div>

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
