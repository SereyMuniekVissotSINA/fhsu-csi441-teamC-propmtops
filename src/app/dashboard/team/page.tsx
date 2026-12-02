import type { Metadata } from "next";
import Link from "next/link";

import { canMintKey, ownKeysOnly, requireSessionPage } from "@/lib/authz";
import { initialsOf } from "@/lib/initials";
import { prisma } from "@/lib/prisma";
import {
  isInitialVersion,
  mergeActivity,
  relativeTime,
  workspaceKind,
  type ActivityEvent,
} from "@/lib/team-activity";
import { formatTokens } from "@/lib/token-analytics";
import { action, panel } from "@/lib/ui";

import { ConnectThisMachine, GenerateApiKey } from "../generate-api-key";
import { DeleteWorkspace } from "../delete-workspace";
import { AddMemberForm, MemberControls, RevokeKeyButton } from "./team-forms";

export const metadata: Metadata = {
  title: "Team | PromptOps",
};

const FEED_LIMIT = 60;
const roleLabel = { OWNER: "Owner", EDITOR: "Editor", VIEWER: "Viewer" } as const;

function Avatar({ name, email, small = false }: { name: string | null; email?: string | null; small?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-semibold text-emerald-300 ${small ? "h-7 w-7 text-[0.7rem]" : "h-9 w-9 text-xs"}`}
    >
      {initialsOf(name, email)}
    </span>
  );
}

export default async function TeamPage({ searchParams }: PageProps<"/dashboard/team">) {
  const session = await requireSessionPage("/dashboard/team");
  const { workspace: requested, member: memberFilter } = await searchParams;

  const workspaces = await prisma.workspace.findMany({
    where: { members: { some: { userId: session.user.id } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, name: true, slug: true, isPersonal: true,
      members: { where: { userId: session.user.id }, select: { role: true } },
      // Prompts, runs, snapshots and keys are counted for the delete
      // confirmation, which spells out what would go rather than saying
      // "everything". One `_count` costs nothing next to the queries below.
      _count: {
        select: { members: true, prompts: true, apiKeys: true, agentRuns: true, snapshots: true },
      },
    },
  });
  if (workspaces.length === 0) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className={`${panel} text-center`}>
          <h1 className="text-xl font-semibold">No workspaces yet</h1>
          <p className="mt-2 text-sm text-zinc-400">Create a workspace on the dashboard to start a team.</p>
          <Link className={`${action} mt-4`} href="/dashboard">Go to the dashboard</Link>
        </div>
      </main>
    );
  }

  const active = workspaces.find((w) => w.slug === requested) ?? workspaces[0];
  const myRole = active.members[0]?.role ?? "VIEWER";
  const isOwner = myRole === "OWNER";
  const workspaceId = active.id;

  const [members, keys, prompts, versions, commits, runs, firstVersions] = await Promise.all([
    prisma.membership.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
      select: { role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.apiKey.findMany({
      // Owners see every key so they can revoke one belonging to a member who
      // left; everyone else sees only their own. Scoped in the query, so
      // another member's key never loads.
      where: { workspaceId, ...ownKeysOnly(myRole, session.user.id) },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, name: true, prefix: true, createdAt: true, lastUsedAt: true, revokedAt: true,
        createdById: true, createdBy: { select: { name: true } },
      },
    }),
    prisma.prompt.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: FEED_LIMIT,
      select: { id: true, title: true, authorId: true, createdAt: true },
    }),
    prisma.promptVersion.findMany({
      where: { prompt: { workspaceId } },
      orderBy: { createdAt: "desc" },
      take: FEED_LIMIT * 2,
      select: { id: true, note: true, authorId: true, createdAt: true, prompt: { select: { id: true, title: true } } },
    }),
    prisma.codeCommit.findMany({
      where: { prompt: { workspaceId } },
      orderBy: { createdAt: "desc" },
      take: FEED_LIMIT,
      select: { id: true, sequence: true, authorId: true, model: true, inputTokens: true, outputTokens: true, createdAt: true, prompt: { select: { id: true, title: true } } },
    }),
    prisma.agentRun.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: FEED_LIMIT,
      select: {
        id: true, sequence: true, authorId: true, agent: true, category: true, createdAt: true,
        restoreRequestedAt: true, restoreRequestedById: true, restoredAt: true,
        _count: { select: { files: true } },
      },
    }),
    // The earliest version of each prompt — its creation, not a later save.
    prisma.promptVersion.findMany({
      where: { prompt: { workspaceId } },
      distinct: ["promptId"],
      orderBy: [{ promptId: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
    }),
  ]);
  const firstVersionIds = new Set(firstVersions.map((v) => v.id));

  // Names for everyone the feed mentions, including people who have since left.
  const names = new Map<string, { name: string | null; email: string | null }>(
    members.map((m) => [m.user.id, { name: m.user.name, email: m.user.email }]),
  );
  const mentioned = new Set<string>();
  for (const id of [
    ...prompts.map((p) => p.authorId), ...versions.map((v) => v.authorId), ...commits.map((c) => c.authorId),
    ...runs.flatMap((r) => [r.authorId, r.restoreRequestedById]), ...keys.map((k) => k.createdById),
  ]) if (id && !names.has(id)) mentioned.add(id);
  if (mentioned.size) {
    for (const user of await prisma.user.findMany({ where: { id: { in: [...mentioned] } }, select: { id: true, name: true, email: true } })) {
      names.set(user.id, { name: user.name, email: user.email });
    }
  }
  const nameOf = (id: string | null) => (id ? names.get(id)?.name ?? names.get(id)?.email ?? "A former member" : "Someone");

  const events: ActivityEvent[][] = [
    prompts.map((p) => ({
      id: `p-${p.id}`, at: p.createdAt, kind: "prompt-created" as const, actorId: p.authorId,
      summary: `created the prompt “${p.title}”`, href: `/dashboard/prompts/${p.id}`,
    })),
    versions
      .filter((v) => !isInitialVersion(v.id, firstVersionIds))
      .map((v) => ({
        id: `v-${v.id}`, at: v.createdAt, kind: "version-saved" as const, actorId: v.authorId,
        summary: `saved a new version of “${v.prompt.title}”`, detail: v.note || undefined, href: `/dashboard/prompts/${v.prompt.id}`,
      })),
    commits.map((c) => {
      const tokens = c.inputTokens === null && c.outputTokens === null ? null : (c.inputTokens ?? 0) + (c.outputTokens ?? 0);
      return {
        id: `c-${c.id}`, at: c.createdAt, kind: "code-generated" as const, actorId: c.authorId,
        summary: `generated code (c${c.sequence}) from “${c.prompt.title}”`,
        detail: [c.model, tokens === null ? null : `${formatTokens(tokens)} tokens`].filter(Boolean).join(" · "),
        href: `/dashboard/prompts/${c.prompt.id}`,
      };
    }),
    runs.flatMap((r) => {
      const list: ActivityEvent[] = [{
        id: `r-${r.id}`, at: r.createdAt, kind: "agent-run", actorId: r.authorId,
        summary: `pushed agent run r${r.sequence}${r.agent ? ` from ${r.agent}` : ""}`,
        detail: `${r._count.files} file${r._count.files === 1 ? "" : "s"} changed${r.category ? ` · ${r.category}` : ""}`,
        href: `/dashboard/runs/${r.id}`,
      }];
      if (r.restoreRequestedAt) list.push({
        id: `rr-${r.id}`, at: r.restoreRequestedAt, kind: "restore-requested", actorId: r.restoreRequestedById,
        summary: `requested a file restore for r${r.sequence}`, href: `/dashboard/runs/${r.id}`,
      });
      if (r.restoredAt) list.push({
        id: `ra-${r.id}`, at: r.restoredAt, kind: "restore-applied", actorId: r.restoreRequestedById ?? r.authorId,
        summary: `had the files of r${r.sequence} restored`, href: `/dashboard/runs/${r.id}`,
      });
      return list;
    }),
    members.map((m) => ({
      id: `m-${m.user.id}`, at: m.createdAt, kind: "member-joined" as const, actorId: m.user.id,
      summary: `joined the workspace as ${roleLabel[m.role].toLowerCase()}`,
    })),
    keys.flatMap((k) => {
      const list: ActivityEvent[] = [{
        id: `k-${k.id}`, at: k.createdAt, kind: "key-created", actorId: k.createdById,
        summary: `created the API key “${k.name}”`,
      }];
      if (k.revokedAt) list.push({ id: `kr-${k.id}`, at: k.revokedAt, kind: "key-revoked", actorId: null, summary: `API key “${k.name}” was revoked` });
      return list;
    }),
  ];

  const filter = typeof memberFilter === "string" && names.has(memberFilter) ? memberFilter : null;
  const feed = mergeActivity(events, { actorId: filter, limit: FEED_LIMIT });
  const now = new Date();

  // Who already holds a key of their own, so an owner adding members can see
  // at a glance who still needs one. Keys are per-person — a member without one
  // either cannot use the CLI or is borrowing somebody else's, and borrowing
  // means their work is credited to that person.
  //
  // Only meaningful for owners: a non-owner's `keys` is just their own, which
  // would make every other member look key-less.
  const membersWithKey = new Set(
    keys.filter((k) => !k.revokedAt).map((k) => k.createdById).filter(Boolean) as string[],
  );
  const base = `/dashboard/team?workspace=${active.slug}`;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-wide text-zinc-500 uppercase">{workspaceKind(active.isPersonal, active._count.members)} workspace</p>
          <h1 className="text-2xl font-semibold">{active.name} · Team</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {members.length} member{members.length === 1 ? "" : "s"} · you are {roleLabel[myRole].toLowerCase()} ·{" "}
            <Link className="text-emerald-400 hover:underline" href={`/dashboard?workspace=${active.slug}`}>prompts</Link> ·{" "}
            <Link className="text-emerald-400 hover:underline" href={`/dashboard/analytics?workspace=${active.slug}`}>token analytics</Link>
          </p>
        </div>
        {workspaces.length > 1 ? (
          <nav aria-label="Workspaces" className="flex flex-wrap gap-2">
            {workspaces.map((w) => (
              <Link key={w.id} href={`/dashboard/team?workspace=${w.slug}`}
                className={w.id === active.id ? `${action} border-emerald-500 text-emerald-400` : action}>
                {w.name} <span className="text-xs text-zinc-500">{workspaceKind(w.isPersonal, w._count.members)}</span>
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_400px]">
        {/* Activity feed */}
        <section className={panel} aria-labelledby="activity-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="activity-heading" className="text-lg font-medium">Team activity</h2>
            <nav aria-label="Filter activity by member" className="flex flex-wrap gap-1 text-sm">
              <Link href={base} className={!filter ? "rounded-lg bg-zinc-800 px-2.5 py-1 text-white" : "rounded-lg px-2.5 py-1 text-zinc-400 hover:text-white"}>Everyone</Link>
              {members.map((m) => (
                <Link key={m.user.id} href={`${base}&member=${m.user.id}`}
                  className={filter === m.user.id ? "rounded-lg bg-zinc-800 px-2.5 py-1 text-white" : "rounded-lg px-2.5 py-1 text-zinc-400 hover:text-white"}>
                  {m.user.id === session.user.id ? "Me" : m.user.name ?? m.user.email}
                </Link>
              ))}
            </nav>
          </div>
          <p className="mt-1 text-xs text-zinc-500">Prompts, saved versions, generated code, agent runs, and membership changes — newest first.</p>

          {feed.length === 0 ? (
            <p className="mt-6 text-sm text-zinc-400">Nothing yet. Activity appears here as your team creates and edits prompts.</p>
          ) : (
            <ol className="mt-5 space-y-4">
              {feed.map((event) => {
                const person = event.actorId ? names.get(event.actorId) : undefined;
                return (
                  <li key={event.id} className="flex gap-3">
                    <Avatar name={person?.name ?? null} email={person?.email} small />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-zinc-200">
                        {event.actorId ? <span className="font-medium text-white">{event.actorId === session.user.id ? "You" : nameOf(event.actorId)}</span> : null}{" "}
                        {event.href ? <Link className="hover:text-emerald-400" href={event.href}>{event.summary}</Link> : event.summary}
                      </p>
                      {event.detail ? <p className="mt-0.5 truncate text-xs text-zinc-400">{event.detail}</p> : null}
                    </div>
                    <time className="shrink-0 text-xs text-zinc-500" dateTime={event.at.toISOString()} title={event.at.toISOString()}>
                      {relativeTime(event.at, now)}
                    </time>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="space-y-8">
          {/* Members */}
          <section className={panel} aria-labelledby="members-heading">
            <h2 id="members-heading" className="text-lg font-medium">Members</h2>
            <ul className="mt-4 divide-y divide-zinc-800">
              {members.map((m) => (
                <li key={m.user.id} className="space-y-3 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.user.name} email={m.user.email} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.user.name ?? "Unnamed"}{m.user.id === session.user.id ? <span className="text-zinc-500"> (you)</span> : null}</p>
                      <p className="truncate text-xs text-zinc-400">{m.user.email}</p>
                    </div>
                    {/* Owners get the key status instead of the role badge —
                        the role is already shown by the controls below. */}
                    {isOwner ? (
                      m.role === "VIEWER" ? null : membersWithKey.has(m.user.id) ? (
                        <span className="shrink-0 text-xs text-zinc-500">has own key</span>
                      ) : (
                        <span className="shrink-0 text-xs text-amber-400">no key yet</span>
                      )
                    ) : (
                      <span className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300">{roleLabel[m.role]}</span>
                    )}
                  </div>
                  {/* Controls on their own row so the name is never squeezed out. */}
                  {isOwner ? (
                    <MemberControls workspaceId={workspaceId} userId={m.user.id} role={m.role}
                      name={m.user.name ?? m.user.email} isSelf={m.user.id === session.user.id} />
                  ) : null}
                </li>
              ))}
            </ul>
            {isOwner ? (
              <div className="mt-5 border-t border-zinc-800 pt-5">
                <h3 className="mb-3 text-sm font-medium text-zinc-300">Add a teammate</h3>
                <AddMemberForm workspaceId={workspaceId} />
                {/* Said here rather than auto-minting on invite: a key is shown
                    exactly once and only its hash is kept, so a key created for
                    someone else would have to be handed over by you — giving you
                    their credential and crediting their work to whoever made it. */}
                <p className="mt-3 text-xs text-zinc-500">
                  New editors mint their own key from this page once they sign in, so their
                  prompts and runs are credited to them. You cannot create one for them — a key
                  is shown only at creation.
                </p>
              </div>
            ) : (
              <p className="mt-4 text-xs text-zinc-500">Only owners can add or remove members.</p>
            )}
          </section>

          {/* Keys — anyone who can write may hold their own. Writes made with
              a key are credited to whoever created it, so a shared key makes
              the whole team's history read as one person's. */}
          {canMintKey(myRole) ? (
            <section className={panel} aria-labelledby="keys-heading">
              <h2 id="keys-heading" className="text-lg font-medium">
                {isOwner ? "Team keys" : "Your keys"}
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Keys let the CLI, the MCP server, and your apps act in this workspace. A key is shown once when created.
                {" "}Anything done with it is credited to you, so use your own rather than sharing one.
                {isOwner ? " You see every member's keys; they see only their own." : ""}
              </p>
              {keys.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-400">No keys yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-zinc-800">
                  {keys.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{k.name} <span className="font-mono text-xs text-zinc-500">{k.prefix}…</span></p>
                        <p className="text-xs text-zinc-400">
                          by {k.createdBy?.name ?? "unknown"} · {k.createdAt.toISOString().slice(0, 10)} ·{" "}
                          {k.lastUsedAt ? `last used ${relativeTime(k.lastUsedAt, now)}` : "never used"}
                        </p>
                      </div>
                      {k.revokedAt ? (
                        <span className="text-xs text-zinc-500">Revoked {k.revokedAt.toISOString().slice(0, 10)}</span>
                      ) : (
                        <RevokeKeyButton workspaceId={workspaceId} keyId={k.id} name={k.name} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-5 space-y-4 border-t border-zinc-800 pt-5">
                <GenerateApiKey workspaceId={workspaceId} />
                <div className="border-t border-zinc-800 pt-4">
                  <ConnectThisMachine
                    workspaceId={workspaceId}
                    isDevelopment={process.env.NODE_ENV === "development"}
                  />
                </div>
              </div>
            </section>
          ) : null}

          {/* Danger zone — owners only, and last, because it ends the page it
              sits on. Gated on OWNER here for presentation; `deleteWorkspaceAction`
              re-checks it, which is what actually enforces the rule. */}
          {isOwner ? (
            <section className={panel} aria-labelledby="danger-heading">
              <h2 id="danger-heading" className="text-lg font-medium text-red-300">
                Danger zone
              </h2>
              <p className="mt-1 mb-4 text-xs text-zinc-500">
                Removes this workspace and everything it holds from the database.
              </p>
              <DeleteWorkspace
                workspaceId={workspaceId}
                name={active.name}
                counts={{
                  prompts: active._count.prompts,
                  apiKeys: active._count.apiKeys,
                  agentRuns: active._count.agentRuns,
                  snapshots: active._count.snapshots,
                  members: active._count.members,
                }}
                isLastWorkspace={workspaces.length === 1}
              />
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
