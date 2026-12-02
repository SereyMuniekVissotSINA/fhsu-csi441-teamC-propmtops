import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import { requireSessionPage } from "@/lib/authz";
import { appUrl } from "@/lib/app-url";
import { platformFromUserAgent } from "@/lib/connect-commands";
import { prisma } from "@/lib/prisma";
import { canMintKey } from "@/lib/roles";
import { action, container, panel } from "@/lib/ui";

import { SetupWalkthrough, type SetupProgress } from "./setup-walkthrough";

export const metadata: Metadata = {
  title: "Setup | PromptOps",
};

// The first-run walkthrough. `/dashboard` sends an account here once, and the
// nav keeps it reachable afterwards.
//
// The steps are checked against real counts rather than remembered flags, so
// the page is honest about a half-finished setup — a key minted but no run ever
// pushed is the state most people are actually in, and a stored "step 3 done"
// would not know that a workspace had since been emptied.
export default async function SetupPage({ searchParams }: PageProps<"/dashboard/setup">) {
  const session = await requireSessionPage("/dashboard/setup");
  const { workspace: requested } = await searchParams;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { setupCompletedAt: true },
  });

  // Scoped on membership inside the query, so a slug from another workspace is
  // indistinguishable from one that does not exist.
  const workspaces = await prisma.workspace.findMany({
    where: { members: { some: { userId: session.user.id } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      members: { where: { userId: session.user.id }, select: { role: true } },
      _count: { select: { prompts: true, snapshots: true, agentRuns: true } },
    },
  });

  if (workspaces.length === 0) {
    // Registration creates a personal workspace, so this is close to
    // unreachable — but an owner can now delete their last one, and a guide
    // whose every command needs a slug has nothing to say without one.
    return (
      <main className={`${container} py-12`}>
        <div className={`${panel} mx-auto max-w-md text-center`}>
          <h1 className="text-xl font-semibold">No workspaces yet</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Setup starts with a workspace — every command here is scoped to one. Create one on
            the dashboard and come back.
          </p>
          <Link className={`${action} mt-4`} href="/dashboard">
            Go to the dashboard
          </Link>
        </div>
      </main>
    );
  }

  const active = workspaces.find((w) => w.slug === requested) ?? workspaces[0];

  // Revoked keys do not count: the step asks whether this workspace has a key
  // that would actually work.
  const liveKeys = await prisma.apiKey.count({
    where: { workspaceId: active.id, revokedAt: null },
  });

  const progress: SetupProgress = {
    workspaceName: active.name,
    workspaceSlug: active.slug,
    canMintKey: active.members[0] ? canMintKey(active.members[0].role) : false,
    hasKey: liveKeys > 0,
    prompts: active._count.prompts,
    snapshots: active._count.snapshots,
    runs: active._count.agentRuns,
  };

  // The commands name this app instance and the reader's own shell, guessed
  // from the user agent so the first render already shows the right ones.
  const userAgent = (await headers()).get("user-agent") ?? "";

  return (
    <main className={`${container} py-10`}>
      <SetupWalkthrough
        progress={progress}
        alreadyCompleted={Boolean(user?.setupCompletedAt)}
        site={await appUrl()}
        platform={platformFromUserAgent(userAgent)}
      />
    </main>
  );
}
