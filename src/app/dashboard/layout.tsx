import Link from "next/link";

import { BackendUnavailable } from "@/components/backend-unavailable";
import { isAuthReady } from "@/lib/backend-status";
import { action, container, page, tabBar, tabItem } from "@/lib/ui";

import { signOutAction } from "./actions";

// The surfaces this app has, in the order they are worked through: write a
// prompt, see how they relate, see what agents did with them, see what it
// cost. Listed once here so the bar and any future command palette agree.
const surfaces = [
  { href: "/dashboard/explorer", label: "Library & graph" },
  // Runs are their own page rather than part of a workspace's prompt listing:
  // they belong to the project on someone's disk, not to a prompt. Linked here
  // because `pops push` is otherwise the only way to find out the page exists.
  { href: "/dashboard/runs", label: "Agent runs" },
  // Aggregates the generation history the prompt pages write, so it belongs
  // beside them rather than inside any one prompt.
  { href: "/dashboard/analytics", label: "Analytics" },
];

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  // Checked once here rather than in every dashboard page.
  if (!(await isAuthReady())) return <BackendUnavailable what="The dashboard" />;

  return (
    <div className={page}>
      {/* Sticky, so the surface switcher stays reachable down a long run log.
          Blurred rather than opaque to keep the page colour showing through. */}
      <nav className="sticky top-0 z-20 border-b border-zinc-800/70 bg-[#080808]/85 backdrop-blur">
        <div className={`${container} flex h-14 items-center gap-6`}>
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

          <form action={signOutAction} className="ml-auto shrink-0">
            <button className={action} type="submit">
              Sign out
            </button>
          </form>
        </div>
      </nav>

      {children}
    </div>
  );
}
