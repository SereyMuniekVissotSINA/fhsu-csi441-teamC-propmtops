import Link from "next/link";
import { Terminal } from "lucide-react";

import type { WorkspaceRole } from "@/generated/prisma/enums";
import { UNFILED } from "@/lib/agent-runs";
import { canEdit } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import {
  code,
  emptyIcon,
  emptyState,
  paneHeader,
  pillMuted,
  sectionLabel,
  surface,
  tableFooter,
} from "@/lib/ui";

import { RunItem, runItemSelect, stamp, type RunItemData } from "./run-item";
import { SnapshotControls } from "./snapshot-controls";

// The log of what coding agents did to local projects in a workspace, filed
// under the snapshot each run was pushed from. Shared by the dashboard and
// /dashboard/runs, so the two show one log rather than two versions of it.
//
// Callers pass a workspace they have already resolved through a
// membership-scoped query; nothing here looks a workspace up by id.

type RunRow = RunItemData & {
  category: string;
  categorySlug: string;
  snapshotId: string | null;
  snapshot: { id: string; name: string; slug: string; archivedAt: Date | null } | null;
  baselineAt: Date | null;
};

type Group = {
  id: string | null;
  name: string;
  slug: string;
  archived: boolean;
  runs: RunRow[];
};

/**
 * Group runs under their snapshot, keeping the order they arrived in — newest
 * first — so the branch worked on most recently leads the page.
 *
 * Grouped by the relation, not by the name: two runs are the same branch
 * because they point at the same snapshot, not because their names match. A
 * run pushed before snapshots belonged to a workspace has none, and collects
 * under one unfiled heading.
 */
function bySnapshot(runs: RunRow[]): Group[] {
  const groups = new Map<string, Group>();
  for (const run of runs) {
    const key = run.snapshotId ?? "";
    const group = groups.get(key);
    if (group) {
      group.runs.push(run);
      continue;
    }
    groups.set(key, {
      id: run.snapshot?.id ?? null,
      name: run.snapshot?.name ?? run.category ?? UNFILED,
      slug: run.snapshot?.slug ?? run.categorySlug ?? "",
      archived: Boolean(run.snapshot?.archivedAt),
      runs: [run],
    });
  }
  return [...groups.values()];
}

export type RunsView = { chosen: string | null; archived: boolean };

/** Read `?snapshot=` and `?archived=1` the same way on every page that shows the log. */
export function runsView(params: { snapshot?: string | string[]; archived?: string | string[] }): RunsView {
  return {
    chosen: typeof params.snapshot === "string" ? params.snapshot : null,
    archived: params.archived === "1",
  };
}

export async function loadRuns(workspaceId: string, { chosen, archived }: RunsView) {
  const runs: RunRow[] = await prisma.agentRun.findMany({
    where: {
      workspaceId,
      // By the relation, so filtering follows the branch rather than a name
      // two branches could share across workspaces.
      ...(chosen ? { snapshot: { slug: chosen } } : {}),
      // Archived branches are out of the way unless asked for, the same rule
      // the snapshots API applies.
      ...(archived || chosen ? {} : { OR: [{ snapshotId: null }, { snapshot: { archivedAt: null } }] }),
    },
    orderBy: { sequence: "desc" },
    take: 100,
    select: {
      ...runItemSelect,
      category: true,
      categorySlug: true,
      snapshotId: true,
      snapshot: { select: { id: true, name: true, slug: true, archivedAt: true } },
      baselineAt: true,
    },
  });

  // Every branch in the workspace, not just the ones with runs listed, so
  // filtering down to one never hides where to go back to — and so a branch
  // baselined but never pushed to is still visible as somewhere runs will land.
  const branches = await prisma.snapshot.findMany({
    where: { workspaceId, ...(archived ? {} : { archivedAt: null }) },
    orderBy: [{ baselinedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      baselinedAt: true,
      archivedAt: true,
      _count: { select: { runs: true } },
    },
  });

  return { runs, branches };
}

type Loaded = Awaited<ReturnType<typeof loadRuns>>;

/**
 * The snapshots card, then one card per snapshot with its runs.
 *
 * `base` is the URL of the page showing the board, including its
 * `?workspace=` — the filter links append to it, so filtering stays on
 * whichever page you started from.
 */
export function RunsBoard({
  workspaceName,
  role,
  view: { chosen, archived },
  data: { runs, branches },
  base,
}: {
  workspaceName: string;
  role: WorkspaceRole;
  view: RunsView;
  data: Loaded;
  base: string;
}) {
  const groups = bySnapshot(runs);

  return (
    <div className="space-y-6">
      {branches.length > 0 ? (
        <section className={surface}>
          <div className={paneHeader}>
            <h2 className={sectionLabel}>Snapshots in {workspaceName}</h2>
            <Link
              href={archived ? base : `${base}&archived=1`}
              className="ml-auto text-xs text-emerald-400 transition hover:text-emerald-300"
            >
              {archived ? "hide archived" : "show archived"}
            </Link>
          </div>

          <ul className="divide-y divide-zinc-800/60">
            {branches.map((branch) => (
              <li
                key={branch.id}
                className="flex flex-wrap items-center gap-3 px-4 py-2.5 transition hover:bg-zinc-900/40"
              >
                <Link
                  href={`${base}&snapshot=${encodeURIComponent(branch.slug)}`}
                  className={
                    chosen === branch.slug
                      ? "text-sm text-emerald-400"
                      : "text-sm text-zinc-200 hover:text-white"
                  }
                >
                  {branch.name}
                </Link>
                {branch.archivedAt ? <span className={pillMuted}>archived</span> : null}
                <span className="font-mono text-xs text-zinc-600">
                  {branch._count.runs} run{branch._count.runs === 1 ? "" : "s"}
                  {branch.baselinedAt ? ` · baselined ${stamp(branch.baselinedAt)}` : " · never baselined"}
                </span>
                {/* Viewers read the log and nothing else. The server checks
                    again regardless; a hidden control is not a boundary. */}
                {canEdit(role) ? (
                  <div className="ml-auto">
                    <SnapshotControls
                      id={branch.id}
                      name={branch.name}
                      runs={branch._count.runs}
                      archived={Boolean(branch.archivedAt)}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>

          {chosen ? (
            <div className={tableFooter}>
              <Link href={base} className="text-emerald-400 transition hover:text-emerald-300">
                ← all runs in this workspace
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}

      {runs.length === 0 ? (
        <div className={surface}>
          <div className={emptyState}>
            <div className={emptyIcon}>
              <Terminal size={18} aria-hidden="true" />
            </div>
            <p className="text-sm text-zinc-300">
              {chosen ? "Nothing under that snapshot yet" : "No runs recorded yet"}
            </p>
            <p className="max-w-md text-sm text-zinc-500">
              {chosen
                ? "Runs pushed against this branch will appear here."
                : "Runs arrive from the CLI, measured against a snapshot you take first."}
            </p>
          </div>

          {chosen ? null : (
            <pre className={`${code} border-t border-zinc-800`}>
              {`pops snapshot                      # pick the workspace, name the branch
# …let the agent edit files…
pops push --prompt "what you asked for"`}
            </pre>
          )}
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.id ?? "unfiled"} className={surface}>
            <div className={paneHeader}>
              <h2 className={sectionLabel}>{group.name}</h2>
              {group.archived ? <span className={pillMuted}>archived</span> : null}
              <span className="font-mono text-xs text-zinc-600">
                {group.runs.length} run{group.runs.length === 1 ? "" : "s"}
              </span>
              {group.slug && !chosen ? (
                <Link
                  href={`${base}&snapshot=${encodeURIComponent(group.slug)}`}
                  className="ml-auto text-xs text-emerald-400 transition hover:text-emerald-300"
                >
                  only this one
                </Link>
              ) : null}
            </div>

            <ul className="divide-y divide-zinc-800/60">
              {group.runs.map((run) => (
                <li key={run.id}>
                  <RunItem run={run} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
