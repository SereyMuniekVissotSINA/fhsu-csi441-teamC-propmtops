import type { Metadata } from "next";
import Link from "next/link";

import { formatCount, formatDuration, percentile } from "@/lib/analytics";
import { requireSessionPage } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import {
  formatTokens,
  tokensByDay,
  tokensByMember,
  tokensByModel,
  tokensByProvider,
  tokensBySource,
  totalsOf,
  type DayTokens,
  type TokenEvent,
} from "@/lib/token-analytics";
import { panel } from "@/lib/ui";

export const metadata: Metadata = {
  title: "Token analytics | PromptOps",
};

// Token analytics for one workspace: tokens per day, per AI provider (brand),
// per model, per member, and per source. Two sources feed it, both already
// stored — nothing here writes:
//   - code generation from a prompt (CodeCommit, attributed to its author)
//   - usage reported by apps through a workspace API key (UsageRecord,
//     attributed to the person who created that key)
//
// Owners see the whole workspace and can narrow to themselves; everyone else
// sees only their own usage.

const WINDOWS = [7, 30, 90] as const;
const DEFAULT_WINDOW = 30;

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-5">
      <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{value}</p>
      {detail ? <p className="mt-1 text-xs text-zinc-500">{detail}</p> : null}
    </div>
  );
}

/**
 * Tokens per day as one series of bars. One measure, one axis, no legend: the
 * heading names it, input/output split is in each bar's tooltip and the table.
 */
function DailyTokensChart({ days }: { days: DayTokens[] }) {
  const peak = Math.max(...days.map((d) => d.total), 1);
  const width = 720;
  const height = 170;
  const floor = height - 22;
  const top = 18;
  const slot = width / days.length;
  const barWidth = Math.max(slot - 2, 1);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" preserveAspectRatio="none"
      aria-label={`Tokens per day over the last ${days.length} days, peaking at ${formatTokens(peak)}`}>
      <line x1={0} y1={floor} x2={width} y2={floor} stroke="#27272a" strokeWidth={1} />
      <line x1={0} y1={top} x2={width} y2={top} stroke="#18181b" strokeWidth={1} />
      {days.map((day, index) => {
        const barHeight = day.total === 0 ? 0 : Math.max((day.total / peak) * (floor - top), 2);
        const x = index * slot + (slot - barWidth) / 2;
        return (
          <g key={day.date}>
            <title>
              {`${day.date}: ${formatCount(day.total)} tokens (${formatCount(day.input)} in · ${formatCount(day.output)} out) · ${day.requests} request${day.requests === 1 ? "" : "s"}${day.unmeasured ? ` · ${day.unmeasured} unmeasured` : ""}`}
            </title>
            {barHeight > 0 ? <rect x={x} y={floor - barHeight} width={barWidth} height={barHeight} rx={3} fill="#10b981" /> : null}
            {/* Hit target spans the whole slot so short bars and empty days still show a tooltip. */}
            <rect x={index * slot} y={top} width={slot} height={floor - top} fill="transparent" />
          </g>
        );
      })}
      <text x={0} y={height - 6} className="fill-zinc-500" fontSize={11}>{days[0]?.date.slice(5)}</text>
      <text x={width} y={height - 6} textAnchor="end" className="fill-zinc-500" fontSize={11}>{days[days.length - 1]?.date.slice(5)}</text>
      <text x={4} y={13} className="fill-zinc-500" fontSize={11}>peak {formatTokens(peak)}</text>
    </svg>
  );
}

/** A labelled magnitude row: name, bar, value. Identity is the text, never the colour. */
function BarRow({ label, value, peak, display, hint }: { label: string; value: number; peak: number; display: string; hint?: string }) {
  const share = peak === 0 ? 0 : (value / peak) * 100;
  return (
    <li className="flex items-center gap-3" title={`${label}: ${display}${hint ? ` · ${hint}` : ""}`}>
      <span className="w-36 shrink-0 truncate text-sm text-zinc-300">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-900">
        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${value > 0 ? Math.max(share, 1) : 0}%` }} />
      </span>
      <span className="w-32 shrink-0 text-right text-sm tabular-nums text-zinc-300">
        {display}
        {hint ? <span className="ml-2 text-xs text-zinc-500">{hint}</span> : null}
      </span>
    </li>
  );
}

function pill(active: boolean) {
  return active ? "rounded-lg bg-zinc-800 px-3 py-1.5 text-sm text-white" : "rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:text-white";
}

export default async function TokenAnalyticsPage({ searchParams }: PageProps<"/dashboard/analytics">) {
  const session = await requireSessionPage("/dashboard/analytics");
  const { workspace: requested, days: requestedDays, scope: requestedScope } = await searchParams;
  const me = session.user.id;

  const workspaces = await prisma.workspace.findMany({
    where: { members: { some: { userId: me } } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, slug: true, members: { where: { userId: me }, select: { role: true } } },
  });
  if (workspaces.length === 0) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className={`${panel} text-center`}>
          <h1 className="text-xl font-semibold">No workspaces yet</h1>
          <p className="mt-2 text-sm text-zinc-400">Token analytics appear once a workspace has AI usage.</p>
        </div>
      </main>
    );
  }

  const active = workspaces.find((w) => w.slug === requested) ?? workspaces[0];
  const isOwner = active.members[0]?.role === "OWNER";
  // Only owners may see other members' usage; everyone else is always "mine".
  const scope: "all" | "mine" = isOwner && requestedScope !== "mine" ? "all" : "mine";

  const parsedDays = Number(requestedDays);
  const windowDays = WINDOWS.includes(parsedDays as (typeof WINDOWS)[number]) ? parsedDays : DEFAULT_WINDOW;
  const now = new Date();
  const since = new Date(now.getTime() - windowDays * 86_400_000);

  const [commits, usage, members] = await Promise.all([
    prisma.codeCommit.findMany({
      where: { prompt: { workspaceId: active.id }, createdAt: { gte: since }, ...(scope === "mine" ? { authorId: me } : {}) },
      select: { createdAt: true, model: true, inputTokens: true, outputTokens: true, elapsedMs: true, authorId: true },
    }),
    prisma.usageRecord.findMany({
      where: {
        promptVersion: { prompt: { workspaceId: active.id } },
        measuredAt: { gte: since },
        ...(scope === "mine" ? { apiKey: { createdById: me } } : {}),
      },
      select: { measuredAt: true, model: true, inputTokens: true, outputTokens: true, latencyMs: true, apiKey: { select: { createdById: true } } },
    }),
    prisma.membership.findMany({
      where: { workspaceId: active.id },
      select: { user: { select: { id: true, name: true, email: true } } },
    }),
  ]);

  const events: TokenEvent[] = [
    ...commits.map((c) => ({ at: c.createdAt, model: c.model, inputTokens: c.inputTokens, outputTokens: c.outputTokens, userId: c.authorId, source: "generation" as const })),
    ...usage.map((u) => ({ at: u.measuredAt, model: u.model, inputTokens: u.inputTokens, outputTokens: u.outputTokens, userId: u.apiKey.createdById, source: "app" as const })),
  ];

  // Median latency per model across both sources (ms).
  const latencies = new Map<string, number[]>();
  for (const c of commits) latencies.set(c.model || "unknown", [...(latencies.get(c.model || "unknown") ?? []), c.elapsedMs]);
  for (const u of usage) latencies.set(u.model || "unknown", [...(latencies.get(u.model || "unknown") ?? []), u.latencyMs]);

  const totals = totalsOf(events);
  const days = tokensByDay(events, windowDays, now);
  const providers = tokensByProvider(events);
  const models = tokensByModel(events);
  const sources = tokensBySource(events);
  const people = tokensByMember(events);
  const busiest = days.reduce((best, day) => (day.total > best.total ? day : best), days[0]);
  const activeDays = days.filter((d) => d.requests > 0).length;

  const names = new Map(members.map((m) => [m.user.id, m.user.name ?? m.user.email]));
  const unknownIds = people.map((p) => p.userId).filter((id): id is string => !!id && !names.has(id));
  if (unknownIds.length) {
    for (const u of await prisma.user.findMany({ where: { id: { in: unknownIds } }, select: { id: true, name: true, email: true } })) {
      names.set(u.id, `${u.name ?? u.email} (former member)`);
    }
  }

  const href = (changes: { workspace?: string; days?: number; scope?: string }) => {
    const params = new URLSearchParams({
      workspace: changes.workspace ?? active.slug,
      days: String(changes.days ?? windowDays),
    });
    const nextScope = changes.scope ?? scope;
    if (nextScope === "mine") params.set("scope", "mine");
    return `/dashboard/analytics?${params}`;
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">Token analytics</h1>
        <p className="mt-1 text-sm text-zinc-400">
          {scope === "all" ? "Everyone’s" : "Your"} AI token usage in {active.name} over the last {windowDays} days —
          by day, AI provider, and model.
        </p>

        {/* Filters in one row above the charts. */}
        <div className="mt-5 flex flex-wrap items-center gap-6">
          {workspaces.length > 1 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs tracking-wide text-zinc-500 uppercase">Workspace</span>
              {workspaces.map((w) => <Link key={w.id} href={href({ workspace: w.slug, scope: "all" })} className={pill(w.id === active.id)}>{w.name}</Link>)}
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="text-xs tracking-wide text-zinc-500 uppercase">Window</span>
            {WINDOWS.map((option) => <Link key={option} href={href({ days: option })} className={pill(option === windowDays)}>{option}d</Link>)}
          </div>
          {isOwner ? (
            <div className="flex items-center gap-2">
              <span className="text-xs tracking-wide text-zinc-500 uppercase">Show</span>
              <Link href={href({ scope: "all" })} className={pill(scope === "all")}>Whole team</Link>
              <Link href={href({ scope: "mine" })} className={pill(scope === "mine")}>Only me</Link>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">Showing your own usage. Owners can see the whole team’s.</p>
          )}
        </div>
      </header>

      {events.length === 0 ? (
        <div className={`${panel} text-center`}>
          <h2 className="text-lg font-semibold">No AI usage in this window</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-400">
            Usage appears when someone generates code from a prompt, or when an app reports a request with a
            workspace API key (see How to connect). Try a longer window.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
            <Tile label="Tokens used" value={formatTokens(totals.total)}
              detail={`${formatCount(totals.input)} in · ${formatCount(totals.output)} out${totals.unmeasured ? ` · ${totals.unmeasured} request${totals.unmeasured === 1 ? "" : "s"} unmeasured` : ""}`} />
            <Tile label="Requests" value={formatCount(totals.requests)} detail={`on ${activeDays} of ${windowDays} days`} />
            <Tile label="AI providers" value={String(providers.length)} detail={providers.slice(0, 3).map((p) => p.label).join(", ")} />
            <Tile label="Busiest day" value={busiest && busiest.total > 0 ? formatTokens(busiest.total) : "—"}
              detail={busiest && busiest.total > 0 ? busiest.date : "no measured tokens"} />
          </section>

          <section className={panel} aria-labelledby="daily-heading">
            <h2 id="daily-heading" className="text-sm font-semibold text-zinc-300">Tokens per day</h2>
            <p className="mt-1 mb-4 text-xs text-zinc-500">Hover a day for input, output, and request counts. Days are UTC.</p>
            <DailyTokensChart days={days} />
            <details className="mt-4">
              <summary className="cursor-pointer text-xs text-zinc-400 hover:text-white">Show daily table</summary>
              <div className="mt-3 max-h-72 overflow-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-zinc-800 text-left text-xs tracking-wide text-zinc-500 uppercase">
                    <th className="pb-2 pr-4 font-medium">Day</th><th className="pb-2 pr-4 text-right font-medium">Requests</th>
                    <th className="pb-2 pr-4 text-right font-medium">Input</th><th className="pb-2 pr-4 text-right font-medium">Output</th>
                    <th className="pb-2 text-right font-medium">Total</th></tr></thead>
                  <tbody className="text-zinc-300">
                    {[...days].reverse().filter((d) => d.requests > 0).map((d) => (
                      <tr key={d.date} className="border-b border-zinc-900 last:border-0">
                        <td className="py-1.5 pr-4">{d.date}</td><td className="py-1.5 pr-4 text-right tabular-nums">{d.requests}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatCount(d.input)}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatCount(d.output)}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatCount(d.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className={panel} aria-labelledby="providers-heading">
              <h2 id="providers-heading" className="mb-4 text-sm font-semibold text-zinc-300">AI providers</h2>
              <ul className="space-y-3">
                {providers.map((p) => (
                  <BarRow key={p.provider} label={p.label} value={p.total} peak={providers[0].total}
                    display={formatTokens(p.total)}
                    hint={totals.total ? `${Math.round((p.total / totals.total) * 100)}%` : `${p.requests} req`} />
                ))}
              </ul>
              <p className="mt-4 text-xs text-zinc-500">Tokens by the company behind each model, derived from the model name.</p>
            </section>

            <section className={panel} aria-labelledby="sources-heading">
              <h2 id="sources-heading" className="mb-4 text-sm font-semibold text-zinc-300">Where the tokens came from</h2>
              <ul className="space-y-3">
                <BarRow label="App usage (API key)" value={sources.app.total} peak={Math.max(sources.app.total, sources.generation.total)}
                  display={formatTokens(sources.app.total)} hint={`${sources.app.requests} req`} />
                <BarRow label="Code generation" value={sources.generation.total} peak={Math.max(sources.app.total, sources.generation.total)}
                  display={formatTokens(sources.generation.total)} hint={`${sources.generation.requests} req`} />
              </ul>
              <p className="mt-4 text-xs text-zinc-500">
                App usage is reported by your apps with a workspace key and counted for the key’s creator.
                Code generation is counted for the person who ran it.
              </p>
            </section>
          </div>

          <section className={panel} aria-labelledby="models-heading">
            <h2 id="models-heading" className="mb-4 text-sm font-semibold text-zinc-300">Models</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-zinc-800 text-left text-xs tracking-wide text-zinc-500 uppercase">
                  <th className="pb-2 pr-4 font-medium">Model</th><th className="pb-2 pr-4 font-medium">Provider</th>
                  <th className="pb-2 pr-4 text-right font-medium">Requests</th><th className="pb-2 pr-4 text-right font-medium">Input</th>
                  <th className="pb-2 pr-4 text-right font-medium">Output</th><th className="pb-2 pr-4 text-right font-medium">Total</th>
                  <th className="pb-2 text-right font-medium">Median latency</th></tr></thead>
                <tbody className="text-zinc-300">
                  {models.map((m) => {
                    const median = percentile(latencies.get(m.model) ?? [], 0.5);
                    return (
                      <tr key={m.model} className="border-b border-zinc-900 last:border-0">
                        <td className="py-2 pr-4 font-mono text-xs">{m.model}</td><td className="py-2 pr-4">{m.provider}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{formatCount(m.requests)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{formatCount(m.input)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{formatCount(m.output)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{formatCount(m.total)}{m.unmeasured ? <span className="ml-1 text-xs text-zinc-500">({m.unmeasured} unmeasured)</span> : null}</td>
                        <td className="py-2 text-right tabular-nums">{median === null ? "—" : formatDuration(median)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {scope === "all" ? (
            <section className={panel} aria-labelledby="members-heading">
              <h2 id="members-heading" className="mb-4 text-sm font-semibold text-zinc-300">Usage by member</h2>
              <ul className="space-y-3">
                {people.map((p) => (
                  <BarRow key={p.userId ?? "none"} label={p.userId ? names.get(p.userId) ?? "Unknown" : "Not attributed"}
                    value={p.total} peak={people[0].total} display={formatTokens(p.total)} hint={`${p.requests} req`} />
                ))}
              </ul>
              <p className="mt-4 text-xs text-zinc-500">Visible to owners only.</p>
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}
