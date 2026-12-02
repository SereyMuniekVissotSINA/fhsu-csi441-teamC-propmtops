"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Block, Code } from "@/components/terminal-block";
import { action, pillMuted, pillOk, primary } from "@/lib/ui";

import { completeSetupAction, restartSetupAction, type SetupFormState } from "./actions";

// The first-run walkthrough: from a new account to a first recorded agent run,
// using the deployed app. Nothing here involves the repository — the agent
// connects to the hosted MCP endpoint and `pops` is downloaded from this site;
// the command-by-command detail lives on "How to connect", linked per step.
//
// Two things shape it:
//
//   - Each step reports whether it is already done, from real counts. A static
//     checklist cannot tell you that your key exists but you never pushed a
//     run, which is the state most half-finished setups are actually in.
//   - Steps the app cannot verify say so rather than showing a fake tick.

export type SetupProgress = {
  workspaceName: string;
  workspaceSlug: string;
  isOwner: boolean;
  hasKey: boolean;
  prompts: number;
  snapshots: number;
  runs: number;
};

/** Shown once per step. `null` means "this app cannot tell" — never a tick. */
function Status({ done }: { done: boolean | null }) {
  if (done === null) return <span className={pillMuted}>Can&apos;t detect</span>;
  return done ? <span className={pillOk}>Done</span> : <span className={pillMuted}>To do</span>;
}

export function SetupWalkthrough({
  progress,
  alreadyCompleted,
}: {
  progress: SetupProgress;
  alreadyCompleted: boolean;
}) {
  const [done, doneAction, donePending] = useActionState<SetupFormState, FormData>(
    completeSetupAction,
    {},
  );
  const [restart, restartAction, restartPending] = useActionState<SetupFormState, FormData>(
    restartSetupAction,
    {},
  );
  const slug = progress.workspaceSlug;
  const guide = "text-emerald-400 hover:underline";

  const steps: Array<{
    heading: string;
    done: boolean | null;
    body: React.ReactNode;
    block?: React.ReactNode;
  }> = [
    {
      heading: "Your workspace",
      done: true,
      body: (
        <>
          Registering created <strong className="text-zinc-200">{progress.workspaceName}</strong>{" "}
          for you and made you its owner, so there is nothing to do here. Its slug is{" "}
          <Code>{slug}</Code>. For another one, use{" "}
          <strong className="text-zinc-200">New team workspace</strong> on the{" "}
          <Link className="text-emerald-400 hover:underline" href="/dashboard">
            dashboard
          </Link>
          ; it mints a team key with it.
        </>
      ),
    },
    {
      heading: "Get a workspace API key",
      done: progress.hasKey,
      body: (
        <>
          The key is how your AI agent and the <Code>pops</Code> command reach this app. It is
          shown once and only its hash is stored, so a lost key is replaced rather than
          recovered.{" "}
          {progress.isOwner ? (
            <>
              Use <strong className="text-zinc-200">Generate API key</strong> on the{" "}
              <Link className={guide} href={`/dashboard/team?workspace=${slug}`}>
                Team page
              </Link>{" "}
              or the{" "}
              <Link className={guide} href="/dashboard">
                dashboard
              </Link>
              .
            </>
          ) : (
            <>Generating a key needs the owner role, so ask an owner of this workspace for one.</>
          )}
        </>
      ),
    },
    {
      heading: "Connect your AI agent",
      done: null,
      body: (
        <>
          Claude Code and Codex connect with one command; VS Code Copilot and Cursor with one small
          settings file. Nothing to install — your agent connects to this site with your key.{" "}
          <Link className={guide} href="/dashboard/connect#mcp">
            How to connect
          </Link>{" "}
          fills in the exact command for your agent and computer.
        </>
      ),
    },
    {
      heading: "Write your first prompt",
      done: progress.prompts > 0,
      body: (
        <>
          Use the form on the{" "}
          <Link className={guide} href="/dashboard">
            dashboard
          </Link>
          , or ask your connected agent to <em>save this as a Prompt Ops prompt</em>. Use{" "}
          <Code>{"{{double_braces}}"}</Code> for the parts that change. Saving an edit{" "}
          <strong className="text-zinc-200">appends a version</strong> rather than overwriting
          one, which is what makes the history and compare views possible.{" "}
          {progress.prompts > 0 ? (
            <>
              This workspace has {progress.prompts} prompt{progress.prompts === 1 ? "" : "s"}.
            </>
          ) : null}
        </>
      ),
    },
    {
      heading: "Install pops",
      done: null,
      body: (
        <>
          <Code>pops</Code> is one small file downloaded from this site; it records what your
          agent changes and the tokens it used. It needs Node.js 20+.{" "}
          <Link className={guide} href="/dashboard/connect#install">
            How to connect
          </Link>{" "}
          has the download and sign-in commands for Windows and macOS.
        </>
      ),
    },
    {
      heading: "Record your first agent run",
      done: progress.runs > 0,
      body: (
        <>
          In the project you want changed, one command runs Claude Code or Codex, records the
          real file changes on{" "}
          <Link className={guide} href="/dashboard/runs">
            Agent runs
          </Link>{" "}
          and its token usage on{" "}
          <Link className={guide} href="/dashboard/analytics">
            Token analytics
          </Link>
          . A run can be undone with <Code>pops restore</Code>.{" "}
          {progress.runs > 0 ? (
            <>
              This workspace has {progress.runs} run{progress.runs === 1 ? "" : "s"}.
            </>
          ) : null}
        </>
      ),
      block: (
        <Block
          title="Terminal — in your project"
          hint="Swap claude for codex to use Codex. Copilot and Cursor: see How to connect, step 5."
          code={["cd path/to/your-project", 'pops agent claude "Add an ingredients section"'].join("\n")}
          label="pops agent commands"
          prompt
        />
      ),
    },
  ];

  const detectable = steps.filter((step) => step.done !== null);
  const complete = detectable.filter((step) => step.done).length;

  return (
    <section className="font-system">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="max-w-[850px] text-[clamp(1.75rem,3vw,2.2rem)] leading-[1.14] font-[650] tracking-[-0.035em] text-white">
            Set up Prompt Ops
          </h1>
          <p className="mt-4 max-w-[710px] text-[1.05rem] leading-[1.7] text-zinc-400">
            From a new account to your AI agent&apos;s first recorded run, in order. Steps tick
            themselves off as you do them — reload after finishing one.
          </p>
        </div>
        <p className="text-sm text-zinc-500">
          {complete} of {detectable.length} checkable steps done
        </p>
      </div>

      <ol className="mt-10 space-y-10">
        {steps.map((step, index) => (
          <li key={step.heading} className="grid gap-5 lg:grid-cols-[20rem_1fr] lg:gap-10">
            <div>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[1.075rem] font-[650] tracking-[-0.02em] text-zinc-100">
                  <span className="text-zinc-600">{index + 1}.</span> {step.heading}
                </h2>
                <Status done={step.done} />
              </div>
              <p className="mt-3 text-[0.95rem] leading-[1.65] text-zinc-400">{step.body}</p>
            </div>
            <div className="min-w-0">{step.block}</div>
          </li>
        ))}
      </ol>

      <div className="mt-12 flex flex-wrap items-center gap-3 border-t border-zinc-800/70 pt-6">
        {alreadyCompleted ? (
          <>
            <Link className={primary} href="/dashboard">
              Back to the dashboard
            </Link>
            {/* Clearing the stamp is how the first-run path gets re-tested
                without registering another account. */}
            <form action={restartAction}>
              <button className={action} type="submit" disabled={restartPending}>
                {restartPending ? "Resetting…" : "Show this again at next sign-in"}
              </button>
            </form>
          </>
        ) : (
          <>
            <form action={doneAction}>
              <button className={primary} type="submit" disabled={donePending}>
                {donePending ? "Finishing…" : "Finish setup"}
              </button>
            </form>
            <form action={doneAction}>
              <button className={action} type="submit" disabled={donePending}>
                Skip for now
              </button>
            </form>
            <p className="text-xs text-zinc-500">
              Either way this stops interrupting you. It stays under{" "}
              <strong className="text-zinc-400">Setup</strong> in the nav.
            </p>
          </>
        )}
      </div>

      {done.error || restart.error ? (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {done.error ?? restart.error}
        </p>
      ) : null}
    </section>
  );
}
