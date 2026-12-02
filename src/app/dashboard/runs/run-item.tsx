import Link from "next/link";

import { describeRun, runStats } from "@/lib/agent-runs";
import { pill, pillOk, pillWarn } from "@/lib/ui";

// One agent run as a list row, as the runs board lists it.

export type RunItemData = {
  id: string;
  sequence: number;
  agent: string;
  prompt: string;
  createdAt: Date;
  restoredAt: Date | null;
  restoreRequestedAt: Date | null;
  author: { name: string | null } | null;
  files: { path: string; change: "ADDED" | "MODIFIED" | "REMOVED"; added: number; removed: number }[];
};

/** The Prisma `select` that fills a `RunItemData`, so callers cannot under-fetch. */
export const runItemSelect = {
  id: true,
  sequence: true,
  agent: true,
  prompt: true,
  createdAt: true,
  restoredAt: true,
  restoreRequestedAt: true,
  author: { select: { name: true } },
  files: {
    orderBy: { path: "asc" },
    select: { path: true, change: true, added: true, removed: true },
  },
} as const;

export function stamp(value: Date): string {
  return value.toISOString().slice(0, 16).replace("T", " ");
}

export function RunItem({ run }: { run: RunItemData }) {
  const stats = runStats(run.files);
  return (
    <Link
      href={`/dashboard/runs/${run.id}`}
      className="block px-4 py-3.5 transition hover:bg-zinc-900/40"
    >
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-mono text-xs text-emerald-400">r{run.sequence}</span>
        <h3 className="min-w-0 flex-1 truncate font-medium">{describeRun(run.files)}</h3>
        {/* The diff size reads as one figure, kept in the same column on every
            row so runs compare down the page rather than only within one. */}
        <span className="shrink-0 font-mono text-xs text-zinc-500">
          {stats.files} file{stats.files === 1 ? "" : "s"} ·{" "}
          <span className="text-emerald-400">+{stats.added}</span>{" "}
          <span className="text-red-400">−{stats.removed}</span>
        </span>
      </div>

      {run.prompt ? (
        <p className="mt-1.5 line-clamp-2 font-mono text-xs leading-5 text-zinc-500">
          {run.prompt}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-600">
        {run.agent ? <span className={pill}>{run.agent}</span> : null}
        {run.restoredAt ? (
          <span className={pillOk}>restored</span>
        ) : run.restoreRequestedAt ? (
          <span className={pillWarn}>restore requested</span>
        ) : null}
        <span className="ml-auto">
          {run.author?.name ?? "Unknown"} · {stamp(run.createdAt)}
        </span>
      </div>
    </Link>
  );
}
