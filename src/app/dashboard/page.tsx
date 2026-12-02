import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Layers } from "lucide-react";

import { canMintKey, requireSessionPage } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { workspaceKind } from "@/lib/team-activity";
import {
  container,
  emptyIcon,
  emptyState,
  paneHeader,
  sectionLabel,
  surface,
  tabBar,
  tabItem,
  tabItemActive,
} from "@/lib/ui";

import { DeleteWorkspace } from "./delete-workspace";
import { ConnectThisMachine, GenerateApiKey } from "./generate-api-key";
import { NewPersonalWorkspaceForm, NewWorkspaceForm } from "./new-forms";
import { RunsBoard, loadRuns, runsView } from "./runs/runs-board";

export const metadata: Metadata = {
  title: "Dashboard | PromptOps",
};

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireSessionPage("/dashboard");
  const params = await searchParams;
  const requested = params.workspace;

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

  const view = runsView(params);
  const runs = await loadRuns(active.id, view);

  return (
    <main className={`${container} py-8`}>
      {/* Which workspace, before what is in it: the switcher is the outermost
          choice on this page, so it sits above everything it changes.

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

      {/* Always shown, even for a single workspace: with no title row on this
          page, this is where you read which workspace you are in. The h1 keeps
          that for screen readers, which skip a nav's look of "selected". */}
      <h1 className="sr-only">{active.name}</h1>
      <nav aria-label="Workspaces" className={`${tabBar} mb-6`}>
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

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        {/* The same snapshot-by-snapshot log as /dashboard/runs, so the
            dashboard is where a run is first seen. Filter links point back at
            this page so narrowing to one snapshot does not navigate away. */}
        <RunsBoard
          workspaceName={active.name}
          role={role}
          view={view}
          data={runs}
          base={`/dashboard?workspace=${active.slug}`}
        />

        <aside className="space-y-4">
          {/* Prompts live in Library & graph and are written from the CLI and
              MCP server, so the sidebar leads with making a workspace. Not gated on
              `role`: it creates a new workspace the caller owns, so their role
              in the one being viewed is irrelevant. */}
          <div className={surface}>
            <div className={paneHeader}>
              <h2 className={sectionLabel}>New personal workspace</h2>
            </div>
            <div className="p-4">
              <p className="mb-3 text-xs text-zinc-500">
                Private to you. Mint a key here afterwards to reach it from the CLI.
              </p>
              <NewPersonalWorkspaceForm />
            </div>
          </div>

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
