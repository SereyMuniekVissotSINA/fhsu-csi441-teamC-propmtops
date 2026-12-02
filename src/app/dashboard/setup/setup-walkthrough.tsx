"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Block, Code } from "@/components/terminal-block";
import { SHELL_NAME, type Platform } from "@/lib/connect-commands";
import { action, pillMuted, pillOk, primary } from "@/lib/ui";

import { completeSetupAction, restartSetupAction, type SetupFormState } from "./actions";

// The first-run walkthrough: from a new account to a first recorded agent run,
// using the deployed app. Installing `pops` and connecting an agent are covered
// once, on "How to connect"; this page links there rather than repeating them.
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
  canMintKey: boolean;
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
  site,
  platform,
}: {
  progress: SetupProgress;
  alreadyCompleted: boolean;
  /** This app instance's address, which every command names. */
  site: string;
  /** The reader's shell, guessed from the user agent. */
  platform: Platform;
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
  const shell = SHELL_NAME[platform];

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
          <Code>{slug}</Code> — that is what the commands below pass to{" "}
          <Code>--workspace</Code>. For another one, use{" "}
          <strong className="text-zinc-200">New team workspace</strong> on the{" "}
          <Link className={guide} href="/dashboard">
            dashboard
          </Link>
          ; it mints a team key with it.
        </>
      ),
    },
    {
      heading: "Create a workspace API key",
      done: progress.hasKey,
      body: (
        <>
          The commands on this page use <Code>pops</Code> — install it first, and connect your
          AI agent, on{" "}
          <Link className={guide} href="/dashboard/connect#install">
            How to connect
          </Link>
          . The key is how <Code>pops</Code> and your AI agent reach this app. It is shown once and
          only its hash is stored, so a lost key is replaced rather than recovered.{" "}
          <Code>--save</Code> writes it to your home folder — sign in once and every project on
          this computer uses it.{" "}
          {progress.canMintKey ? (
            <>
              You can also use <strong className="text-zinc-200">Generate API key</strong> on the{" "}
              <Link className={guide} href={`/dashboard/team?workspace=${slug}`}>
                Team page
              </Link>
              .
            </>
          ) : (
            <>Minting a key needs edit rights; you are a viewer here, so ask an owner to promote you rather than for their key — a borrowed key credits your work to them.</>
          )}
        </>
      ),
      block: (
        <Block
          title={shell}
          hint="Signs in with your account password, then creates and saves a key for this computer."
          code={[
            `pops auth login --email you@example.com --url ${site}`,
            `pops keys create --name "my laptop" --workspace ${slug} --save`,
            "pops whoami",
          ].join("\n")}
          label="API key commands"
          prompt
          wrap
        />
      ),
    },
    {
      heading: "Write your first prompt",
      done: progress.prompts > 0,
      body: (
        <>
          Use <Code>{"{{double_braces}}"}</Code> for the parts that change — those become the
          prompt&apos;s variables. Saving an edit <strong className="text-zinc-200">appends
          a version</strong> rather than overwriting one, which is what makes the history and
          compare views possible.{" "}
          {progress.prompts > 0 ? (
            <>
              This workspace has {progress.prompts} prompt{progress.prompts === 1 ? "" : "s"}.
            </>
          ) : null}
        </>
      ),
      block: (
        <Block
          title={`${shell} — or use the dashboard form`}
          code={[
            `pops new --title "Code review" --body "Review {{file}} for {{concern}}"`,
            "pops prompts",
            `pops edit "Code review" --body "..." --note "tightened the tone"`,
            `pops history "Code review" v1..v2`,
          ].join("\n")}
          label="prompt commands"
          prompt
          wrap
        />
      ),
    },
    {
      heading: "Record a snapshot",
      done: progress.snapshots > 0,
      body: (
        <>
          A snapshot baselines the files in a project folder, so a later push can diff against
          it. It writes <Code>.pops/</Code> into <em>that</em> folder — add it to the
          project&apos;s <Code>.gitignore</Code>. Build output and{" "}
          <Code>node_modules</Code> are never tracked, so editing only those gives an empty
          diff on purpose.{" "}
          {progress.snapshots > 0 ? (
            <>
              This workspace has {progress.snapshots} snapshot
              {progress.snapshots === 1 ? "" : "s"}.
            </>
          ) : null}
        </>
      ),
      block: (
        <Block
          title={`${shell} — in the project you want to track`}
          code={[
            "cd path/to/your-project",
            `pops snapshot my-test --workspace ${slug}`,
            "# ... let an agent edit files, or edit them yourself ...",
            "pops status --diff",
          ].join("\n")}
          label="snapshot commands"
          prompt
          wrap
        />
      ),
    },
    {
      heading: "Push the run",
      done: progress.runs > 0,
      body: (
        <>
          The diff comes from the filesystem, not from the agent&apos;s account of what it did —
          which is what makes a run worth restoring from. It appears on{" "}
          <Link className={guide} href="/dashboard/runs">
            Agent runs
          </Link>{" "}
          with the same diff you saw in the terminal.{" "}
          {progress.runs > 0 ? (
            <>
              This workspace has {progress.runs} run{progress.runs === 1 ? "" : "s"}.
            </>
          ) : null}
        </>
      ),
      block: (
        <Block
          title={shell}
          hint="A run stores the pre-run contents, so restore can put them back."
          code={[
            `pops push --prompt "what you asked the agent for" --agent copilot`,
            "pops restore r12 --yes",
          ].join("\n")}
          label="push and restore commands"
          prompt
          wrap
        />
      ),
    },
    {
      heading: "Or let pops run your agent",
      done: null,
      body: (
        <>
          With Claude Code or Codex, one command does the last two steps for you: it baselines,
          runs the agent with the account signed in on your computer, pushes the run, and reports
          the tokens it used to{" "}
          <Link className={guide} href="/dashboard/analytics">
            Token analytics
          </Link>
          .
        </>
      ),
      block: (
        <Block
          title={`${shell} — in your project`}
          hint="Swap claude for codex to use Codex. Add --model to pick a model."
          code={["cd path/to/your-project", 'pops agent claude "Add an ingredients section"'].join(
            "\n",
          )}
          label="pops agent commands"
          prompt
          wrap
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
