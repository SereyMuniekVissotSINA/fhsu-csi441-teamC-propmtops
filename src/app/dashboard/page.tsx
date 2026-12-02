import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, Layers } from "lucide-react";

import { canEdit, canMintKey, requireSessionPage } from "@/lib/authz";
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

import { DeleteWorkspace } from "./delete-workspace";
import { ConnectThisMachine, GenerateApiKey } from "./generate-api-key";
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

  // A new account is sent through the setup guide once. Checked here rather
  // than in the layout on purpose: a layout-level redirect would also catch
  // /dashboard/setup itself and loop, and would trap someone who just wants to
  // look at another page first. Finishing or skipping stamps the column, so
  // this fires once per account and never again.
  const { setupCompletedAt } = (await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { setupCompletedAt: true },
  })) ?? { setupCompletedAt: new Date() };
  if (!setupCompletedAt) redirect("/dashboard/setup");

  // Server component reads Prisma directly — going back out through the API
  // routes would add a round trip for no benefit.
  const workspaces = await prisma.workspace.findMany({
    where: { members: { some: { userId: session.user.id } } },
    orderBy: { createdAt: "asc" },
    include: {
      members: { where: { userId: session.user.id }, select: { role: true } },
      _count: {
        select: { prompts: true, members: true, apiKeys: true, agentRuns: true, snapshots: true },
      },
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

  // Two tabs, because the two kinds answer different questions: "my own
  // scratch space" and "the places I work with other people". Registration
  // makes exactly one personal workspace, so Personal is usually a single
  // destination while Team grows.
  const personal = workspaces.filter((w) => w.isPersonal);
  const team = workspaces.filter((w) => !w.isPersonal);

  const active = workspaces.find((w) => w.slug === requested) ?? workspaces[0];
  const role = active.members[0]?.role ?? "VIEWER";
  // The tab follows the workspace rather than its own query parameter: one
  // source of truth means a link can never select a workspace while showing
  // the other tab as current.
  const activeIsPersonal = active.isPersonal;
  const group = activeIsPersonal ? personal : team;

  const tabs = [
    { label: "Personal", list: personal, current: activeIsPersonal },
    { label: "Team", list: team, current: !activeIsPersonal },
  ].filter((tab) => tab.list.length > 0);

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
          choice on this page, so it sits above the title it changes.

          Two levels — kind, then which one of that kind. A tab is a link to
          the first workspace in its group rather than a filter, so every tab
          is a real destination and the page never renders a selected tab with
          nothing under it. Tabs with no workspaces are dropped entirely. */}
      {tabs.length > 1 ? (
        <nav aria-label="Workspace kind" className={`${tabBar} mb-3`}>
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              href={`/dashboard?workspace=${tab.list[0].slug}`}
              aria-current={tab.current ? "page" : undefined}
              className={tab.current ? tabItemActive : tabItem}
            >
              {tab.label}
              <span className="text-xs text-zinc-500">{tab.list.length}</span>
            </Link>
          ))}
        </nav>
      ) : null}

      {/* The second level only earns its row when the active tab holds more
          than one workspace — with a single personal workspace there is
          nothing to choose between. */}
      {group.length > 1 ? (
        <nav aria-label="Workspaces" className={`${tabBar} mb-5`}>
          {group.map((workspace) => (
            <Link
              key={workspace.id}
              href={`/dashboard?workspace=${workspace.slug}`}
              aria-current={workspace.id === active.id ? "page" : undefined}
              className={workspace.id === active.id ? tabItemActive : tabItem}
            >
              {workspace.name}
              <span className="text-xs text-zinc-500">
                {workspaceKind(workspace.isPersonal, workspace._count.members)}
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
        <span className={pill}>{workspaceKind(active.isPersonal, active._count.members)}</span>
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

          {/* Gated on `canMintKey`, which is EDITOR: a key carries exactly the
              authority of whoever issued it, and writes made with it are
              attributed to them — so each member holds their own rather than
              sharing the owner's. Viewers, who cannot write, get nothing to
              mint. The action re-checks this. */}
          {canMintKey(role) ? (
            <div className={surface}>
              <div className={paneHeader}>
                <h2 className={sectionLabel}>API key</h2>
              </div>
              <div className="space-y-4 p-4">
                <GenerateApiKey workspaceId={active.id} />
                {/* `NODE_ENV` is read on the server and passed down: a client
                    component cannot see it, and the action re-checks it. */}
                <div className="border-t border-zinc-800 pt-4">
                  <ConnectThisMachine
                    workspaceId={active.id}
                    isDevelopment={process.env.NODE_ENV === "development"}
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* Whoever creates a workspace is made its owner, so this is where
              "delete the one I made" lives. Offered here as well as on the
              Team page because the dashboard is where you switch between
              workspaces, and so is where you notice one you no longer want.
              OWNER here is presentation; `deleteWorkspaceAction` re-checks it. */}
          {role === "OWNER" ? (
            <div className={surface}>
              <div className={paneHeader}>
                <h2 className={`${sectionLabel} text-red-300`}>Delete workspace</h2>
              </div>
              <div className="p-4">
                <DeleteWorkspace
                  workspaceId={active.id}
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
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
