import type { Metadata } from "next";
import Link from "next/link";
import { Terminal } from "lucide-react";

import { requireSessionPage } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import {
  container,
  entityHeader,
  entityIcon,
  entityTitle,
  pill,
  tabBar,
  tabItem,
  tabItemActive,
} from "@/lib/ui";

import { RunsBoard, loadRuns, runsView } from "./runs-board";

export const metadata: Metadata = {
  title: "Agent runs | PromptOps",
};

// The log of what coding agents did to local projects in this workspace,
// filed under the snapshot category each run was pushed from. The dashboard
// renders the same board; this page adds the explanation and a switcher over
// every workspace at once.
//
// Scoped on membership inside the query, the way the prompt pages are: a run in
// someone else's workspace is indistinguishable from one that is not there.

export default async function RunsPage({ searchParams }: PageProps<"/dashboard/runs">) {
  const session = await requireSessionPage("/dashboard/runs");
  const params = await searchParams;

  const workspaces = await prisma.workspace.findMany({
    where: { members: { some: { userId: session.user.id } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      members: { where: { userId: session.user.id }, select: { role: true } },
    },
  });

  const active = workspaces.find((entry) => entry.slug === params.workspace) ?? workspaces[0];
  const role = active?.members[0]?.role ?? "VIEWER";
  const view = runsView(params);
  const data = active ? await loadRuns(active.id, view) : { runs: [], branches: [] };

  return (
    <main className={`${container} py-8`}>
      {workspaces.length > 1 ? (
        <nav aria-label="Workspaces" className={`${tabBar} mb-5`}>
          {workspaces.map((workspace) => (
            <Link
              key={workspace.id}
              href={`/dashboard/runs?workspace=${workspace.slug}`}
              aria-current={workspace.id === active?.id ? "page" : undefined}
              className={workspace.id === active?.id ? tabItemActive : tabItem}
            >
              {workspace.name}
            </Link>
          ))}
        </nav>
      ) : null}

      <header className="mb-8">
        <div className={entityHeader}>
          <div className={entityIcon}>
            <Terminal size={18} aria-hidden="true" />
          </div>
          <h1 className={entityTitle}>Agent runs</h1>
          <span className={pill}>
            {data.runs.length} run{data.runs.length === 1 ? "" : "s"}
          </span>
        </div>

        <p className="mt-3 max-w-2xl text-sm text-zinc-400">
          What a coding agent changed on a local project, taken from the filesystem rather
          than from the agent&apos;s own account of it. Runs are filed under the snapshot
          they were measured against, and each one can be undone on the machine that holds
          the files.
        </p>
      </header>

      <RunsBoard
        workspaceName={active?.name ?? ""}
        role={role}
        view={view}
        data={data}
        base={`/dashboard/runs?workspace=${active?.slug ?? ""}`}
      />
    </main>
  );
}
