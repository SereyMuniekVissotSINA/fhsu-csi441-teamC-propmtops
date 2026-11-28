import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Layers } from "lucide-react";

import { canEdit, requireSessionPage } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { workspaceKind } from "@/lib/team-activity";
import { cn } from "@/lib/utils";
import {
  container,
  emptyIcon,
  emptyState,
  entityHeader,
  entityIcon,
  entityTitle,
  paneHeader,
  pill,
  sectionLabel,
  surface,
  tabBar,
  tabItem,
  tabItemActive,
} from "@/lib/ui";

import { GenerateApiKey } from "./generate-api-key";
import { NewPromptForm, NewWorkspaceForm } from "./new-forms";

export const metadata: Metadata = {
  title: "Dashboard | PromptOps",
};

function tagList(tags: string) {
  return tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireSessionPage("/dashboard");
  const { workspace: requested } = await searchParams;

  // Server component reads Prisma directly — going back out through the API
  // routes would add a round trip for no benefit.
  const workspaces = await prisma.workspace.findMany({
    where: { members: { some: { userId: session.user.id } } },
    orderBy: { createdAt: "asc" },
    include: {
      members: { where: { userId: session.user.id }, select: { role: true } },
      _count: { select: { prompts: true, members: true } },
    },
  });

  if (workspaces.length === 0) {
    return (
      <main className={`${container} py-12`}>
        <div className={`${surface} mx-auto max-w-md`}>
          <div className={emptyState}>
            <div className={emptyIcon}>
              <Layers size={18} aria-hidden="true" />
            </div>
            <h1 className="text-base font-medium">No workspaces yet</h1>
            <p className="max-w-xs text-sm text-zinc-500">
              A workspace holds prompts, their history, and the keys that reach them.
            </p>
          </div>
          <div className="border-t border-zinc-800 p-4">
            <NewWorkspaceForm />
          </div>
        </div>
      </main>
    );
  }

  const active =
    workspaces.find((w) => w.slug === requested) ?? workspaces[0];
  const role = active.members[0]?.role ?? "VIEWER";

  const prompts = await prisma.prompt.findMany({
    where: { workspaceId: active.id },
    orderBy: { updatedAt: "desc" },
    include: {
      author: { select: { name: true } },
      versions: { orderBy: { createdAt: "desc" }, take: 1 },
      _count: { select: { versions: true } },
    },
  });

  return (
    <main className={`${container} py-8`}>
      {/* Which workspace, before what is in it: the switcher is the outermost
          choice on this page, so it sits above the title it changes. */}
      {workspaces.length > 1 ? (
        <nav aria-label="Workspaces" className={`${tabBar} mb-5`}>
          {workspaces.map((workspace) => (
            <Link
              key={workspace.id}
              href={`/dashboard?workspace=${workspace.slug}`}
              aria-current={workspace.id === active.id ? "page" : undefined}
              className={workspace.id === active.id ? tabItemActive : tabItem}
            >
              {workspace.name}
              <span className="text-xs text-zinc-500">
                {workspaceKind(workspace.slug, workspace._count.members)}
              </span>
            </Link>
          ))}
        </nav>
      ) : null}

      <header className={`${entityHeader} mb-8`}>
        <div className={entityIcon}>
          <Layers size={18} aria-hidden="true" />
        </div>
        <h1 className={entityTitle}>{active.name}</h1>

        {/* Facts about what you are looking at, not controls: a count and the
            authority you hold over it. */}
        <span className={pill}>
          {active._count.prompts} prompt{active._count.prompts === 1 ? "" : "s"}
        </span>
        <span className={pill}>you are {role.toLowerCase()}</span>
        <span className={pill}>{workspaceKind(active.slug, active._count.members)}</span>
        <Link className={cn(pill, "text-emerald-400 hover:border-emerald-800 hover:text-emerald-300")} href={`/dashboard/team?workspace=${active.slug}`}>
          Team &amp; activity
        </Link>
        <Link className={cn(pill, "text-emerald-400 hover:border-emerald-800 hover:text-emerald-300")} href={`/dashboard/analytics?workspace=${active.slug}`}>
          Token analytics
        </Link>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        {/* One surface with divided rows rather than a stack of separate
            cards: the prompts are a list, and a list should read as one. */}
        <section className={surface}>
          <div className={paneHeader}>
            <h2 className={sectionLabel}>Prompts</h2>
            <span className="font-mono text-xs text-zinc-600">{prompts.length}</span>
          </div>

          {prompts.length === 0 ? (
            <div className={emptyState}>
              <div className={emptyIcon}>
                <FileText size={18} aria-hidden="true" />
              </div>
              <p className="text-sm text-zinc-300">No prompts yet</p>
              <p className="text-sm text-zinc-500">
                {canEdit(role)
                  ? "Write the first one using the form beside this list."
                  : "Ask an editor to add one."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800/60">
              {prompts.map((prompt) => (
                <li key={prompt.id}>
                  <Link
                    href={`/dashboard/prompts/${prompt.id}`}
                    className="block px-4 py-3.5 transition hover:bg-zinc-900/40"
                  >
                    <div className="flex items-baseline gap-3">
                      <h3 className="min-w-0 truncate font-medium">{prompt.title}</h3>
                      {/* The version count is the one number that matters at a
                          glance, so it keeps a fixed place at the row's end. */}
                      <span className="ml-auto shrink-0 font-mono text-xs text-emerald-400">
                        v{prompt._count.versions}
                      </span>
                    </div>

                    <p className="mt-1.5 line-clamp-2 font-mono text-xs leading-5 text-zinc-500">
                      {prompt.versions[0]?.body}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {tagList(prompt.versions[0]?.tags ?? "").map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-zinc-800 px-2 py-0.5 text-xs text-zinc-400"
                        >
                          {tag}
                        </span>
                      ))}
                      <span className="ml-auto text-xs text-zinc-600">
                        {prompt.author.name ?? "Unknown"} ·{" "}
                        {prompt.updatedAt.toISOString().slice(0, 10)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          {/* Viewers can read everything and change nothing, so the editing
              affordances are not rendered for them at all. */}
          {canEdit(role) ? (
            <div className={surface}>
              <div className={paneHeader}>
                <h2 className={sectionLabel}>New prompt</h2>
              </div>
              <div className="p-4">
                <NewPromptForm workspaceId={active.id} />
              </div>
            </div>
          ) : null}

          <div className={surface}>
            <div className={paneHeader}>
              <h2 className={sectionLabel}>New team workspace</h2>
            </div>
            <div className="p-4">
              <p className="mb-3 text-xs text-zinc-500">
                Works like your personal workspace. A team key is created with it.
              </p>
              <NewWorkspaceForm />
            </div>
          </div>

          {/* Keys are gated on OWNER rather than `canEdit` — an editor can
              write prompts but cannot hand out workspace credentials. */}
          {role === "OWNER" ? (
            <div className={surface}>
              <div className={paneHeader}>
                <h2 className={sectionLabel}>API key</h2>
              </div>
              <div className="p-4">
                <GenerateApiKey workspaceId={active.id} />
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
