"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Block, Code } from "@/components/terminal-block";
import { action, field, pillMuted, pillOk, primary } from "@/lib/ui";
import { cn } from "@/lib/utils";

import { completeSetupAction, restartSetupAction, type SetupFormState } from "./actions";

// The first-run walkthrough: how to drive this app locally, end to end.
//
// Written against the surfaces as they actually behave, not as a generic
// getting-started page. Three things shape it:
//
//   - Every command is personalised. The workspace slug and the project path
//     are substituted in, because a guide you have to hand-edit before pasting
//     is a guide people paste wrong.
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
  const [projectPath, setProjectPath] = useState("");

  const repo = projectPath.trim() || "/path/to/Prompt_Ops";
  const slug = progress.workspaceSlug;

  // `bun run pops` is a package.json script, so it only resolves inside the
  // repo. Everywhere else the CLI has to be named by its entry file — which
  // works from any directory, because bun reads the `@/` alias from the entry
  // file's own tsconfig rather than from the working directory.
  const pops = `bun "${repo}/src/cli/index.ts"`;

  const steps: Array<{
    heading: string;
    done: boolean | null;
    body: React.ReactNode;
    block?: React.ReactNode;
  }> = [
    {
      heading: "Run the app locally",
      // You are reading this page, so the server is up and the database is
      // migrated. Nothing else to check.
      done: true,
      body: (
        <>
          Leave this running in its own terminal — the CLI and the MCP server are both clients
          of it, not second routes into the database. It needs <Code>DATABASE_URL</Code> and{" "}
          <Code>AUTH_SECRET</Code> in <Code>.env</Code> first.
        </>
      ),
      block: (
        <Block
          title="Terminal — in the Prompt_Ops folder"
          hint="You are seeing this page, so these have already worked."
          code={["bun install", "bunx --bun prisma migrate deploy", "bun run dev"].join("\n")}
          label="local setup commands"
          prompt
        />
      ),
    },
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
          <Link className="text-emerald-400 hover:underline" href="/dashboard">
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
          The key is how the CLI and your editor reach this app. It is shown once and only its
          hash is stored, so a lost key is replaced rather than recovered.{" "}
          <Code>--save</Code> writes it to{" "}
          <Code>~/.config/promptops/config.json</Code>, which lives in your home directory — log
          in once and every project on this machine can use it.{" "}
          {progress.isOwner ? (
            <>
              You can also use <strong className="text-zinc-200">Generate API key</strong> on the{" "}
              <Link
                className="text-emerald-400 hover:underline"
                href={`/dashboard/team?workspace=${slug}`}
              >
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
          title="Terminal"
          hint="Pass --workspace whenever you own more than one workspace."
          code={[
            "bun run pops auth login --email you@example.com",
            `bun run pops keys create --name "my laptop" --workspace ${slug} --save`,
            "bun run pops whoami",
          ].join("\n")}
          label="API key commands"
          prompt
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
          title="Terminal — or use the dashboard form"
          code={[
            `bun run pops new --title "Code review" --body "Review {{file}} for {{concern}}"`,
            "bun run pops prompts",
            `bun run pops edit "Code review" --body "..." --note "tightened the tone"`,
            `bun run pops history "Code review" v1..v2`,
          ].join("\n")}
          label="prompt commands"
          prompt
        />
      ),
    },
    {
      heading: "Point the CLI at this app from another project",
      done: null,
      body: (
        <>
          This is the part worth testing deliberately. Agent runs record what changed in{" "}
          <em>another</em> folder, so the CLI has to work outside this repo. Fill in your
          Prompt_Ops path above and the commands below become pasteable. Add the first line to{" "}
          <Code>~/.zshrc</Code> and <Code>pops</Code> works anywhere.
        </>
      ),
      block: (
        <Block
          title="Terminal — in any other project folder"
          hint={`The alias points at ${repo}; the config it reads lives in your home directory.`}
          code={[`alias pops='${pops}'`, "cd /path/to/your-other-project", "pops whoami"].join(
            "\n",
          )}
          label="CLI alias commands"
          prompt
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
          title="Terminal — in the project you want to track"
          code={[
            `pops snapshot my-test --workspace ${slug}`,
            "# ... let an agent edit files, or edit them yourself ...",
            "pops status --diff",
          ].join("\n")}
          label="snapshot commands"
          prompt
        />
      ),
    },
    {
      heading: "Push the run",
      done: progress.runs > 0,
      body: (
        <>
          The diff comes from the filesystem, not from the agent&apos;s account of what it did —
          which is what makes a run worth restoring from. It reaches no model, so it needs no AI
          configuration at all. Afterwards it appears on{" "}
          <Link className="text-emerald-400 hover:underline" href="/dashboard/runs">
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
          title="Terminal"
          hint="A run stores the pre-run contents, so restore can put them back."
          code={[
            `pops push --prompt "what you asked the agent for"`,
            "pops restore <run-id> --yes",
            `pops snapshot delete my-test`,
          ].join("\n")}
          label="push and restore commands"
          prompt
        />
      ),
    },
    {
      heading: "Connect your editor",
      done: null,
      body: (
        <>
          The MCP server lets an editor agent list, read, create and append prompts without
          leaving your editor.{" "}
          <Link className="text-emerald-400 hover:underline" href="/dashboard/connect">
            How to connect
          </Link>{" "}
          builds the config for you from your path and key, correctly escaped for your platform.
        </>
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
            Everything needed to drive this app from a terminal and an editor, in order. Steps
            tick themselves off as you do them — reload after running a command.
          </p>
        </div>
        <p className="text-sm text-zinc-500">
          {complete} of {detectable.length} checkable steps done
        </p>
      </div>

      {/* One control, above every block it rewrites. */}
      <label className="mt-8 block max-w-xl">
        <span className="mb-2 block text-[0.75rem] tracking-[0.09em] text-zinc-500 uppercase">
          Your Prompt_Ops folder
        </span>
        <input
          className={cn(field, "font-system-mono rounded-[5px] text-[0.875rem]")}
          value={projectPath}
          onChange={(event) => setProjectPath(event.target.value)}
          placeholder="/Users/you/Prompt_Ops"
          spellCheck={false}
          aria-label="Absolute path to your Prompt_Ops folder"
        />
      </label>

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
