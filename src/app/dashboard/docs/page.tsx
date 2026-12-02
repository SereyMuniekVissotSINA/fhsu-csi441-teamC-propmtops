import type { Metadata } from "next";
import Link from "next/link";

import { Code } from "@/components/terminal-block";
import { requireSessionPage } from "@/lib/authz";
import { container, panel, table, tableWrap, td, th, tr } from "@/lib/ui";

export const metadata: Metadata = {
  title: "Documentation | PromptOps",
};

// The reference page: what the product does, the rules it enforces, and every
// command.
//
// Deliberately not a third walkthrough. `/dashboard/setup` is the first-run
// checklist with live progress, and `/dashboard/connect` wires an editor or a
// terminal to this instance. Both are step-by-step and stateful. This page is
// the thing you come back to once you know the shape — a table you scan, not a
// path you follow — so the three do not compete.
//
// Every command here is transcribed from the CLI's own `--help` and the
// shell's command catalogue (`src/cli/shell.ts`), and every rule from the code
// that enforces it (`src/lib/roles.ts`, `src/lib/api-auth.ts`, the route
// handlers). When one of those changes, this page is wrong until it is edited —
// so prefer quoting behaviour that is unlikely to move.

type Row = [string, string] | [string, string, string];

/**
 * A reference table. Two or three columns, first column monospaced, because
 * every table on this page is "name, what it does" with an optional third note.
 */
function Rows({ head, rows }: { head: string[]; rows: Row[] }) {
  return (
    <div className={`${tableWrap} mt-3`}>
      <table className={table}>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className={tr}>
              <td className={`${td} font-mono text-xs whitespace-nowrap text-emerald-400`}>
                {row[0]}
              </td>
              {row.slice(1).map((cell, i) => (
                <td key={i} className={td}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {lead ? <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">{lead}</p> : null}
      {children}
    </section>
  );
}

const CONTENTS = [
  ["ways-in", "Three ways in"],
  ["pages", "What each page does"],
  ["rules", "Rules that govern your data"],
  ["cli", "Command line"],
  ["shell", "The interactive shell"],
  ["tools", "Editor tools"],
] as const;

export default async function DocsPage() {
  await requireSessionPage("/dashboard/docs");

  return (
    <main className={`${container} py-10`}>
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Documentation</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          What Prompt Ops does, the rules it enforces, and every command. This page is
          reference — to get set up the first time use{" "}
          <Link href="/dashboard/setup" className="text-emerald-400 hover:underline">
            Setup
          </Link>
          , and to wire an editor or a terminal to this instance use{" "}
          <Link href="/dashboard/connect" className="text-emerald-400 hover:underline">
            How to connect
          </Link>
          .
        </p>

        <nav aria-label="On this page" className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
          {CONTENTS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="text-sm text-zinc-400 hover:text-white">
              {label}
            </a>
          ))}
        </nav>
      </header>

      <div className="space-y-10">
        {/* ---------------------------------------------------------------- */}
        <Section
          id="ways-in"
          title="Three ways in"
          lead={
            <>
              The same workspace, reached three ways. They share one API, so a prompt written in
              the editor appears in the web app immediately and vice versa.
            </>
          }
        >
          <Rows
            head={["Surface", "What it is for", "What it needs"]}
            rows={[
              ["web", "Writing and reviewing prompts, history, team, analytics.", "A browser."],
              [
                "editor",
                "An agent that lists, reads, creates and versions prompts without leaving your editor.",
                "An MCP client and a workspace API key.",
              ],
              [
                "pops",
                "Everything the web app does, plus snapshots, agent runs and restores, which exist nowhere else.",
                "Node 20+ and a key.",
              ],
            ]}
          />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section
          id="pages"
          title="What each page does"
          lead="Every page is scoped to one workspace. The switcher at the top of the dashboard decides which."
        >
          <Rows
            head={["Page", "What it shows"]}
            rows={[
              ["Dashboard", "The workspace's prompts, a form to write a new one, and recent agent runs."],
              [
                "Library & graph",
                "Search across prompts, how they relate, and version-to-version comparison.",
              ],
              [
                "Agent runs",
                "The full log of recorded runs and their files, with restore. Reached from the card on the dashboard rather than a tab of its own.",
              ],
              ["Team", "Members and their roles, API keys, and a feed of who did what."],
              [
                "Token analytics",
                "Tokens per day, provider, model and member. Owners see everyone; others see only their own.",
              ],
              ["How to connect", "Generates the editor and terminal configuration for this instance."],
              ["Setup", "A first-run checklist that reports which steps are actually done."],
              ["Profile", "Your name, email and password. Reached from the account menu."],
            ]}
          />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="rules" title="Rules that govern your data">
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className={panel}>
              <h3 className="text-sm font-semibold text-zinc-200">History is append-only</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Editing a prompt writes a <strong className="text-zinc-200">new version</strong>;
                it never rewrites an old one. Restoring an earlier version is also an append — it
                becomes the newest. That is why comparison and history can exist at all, and it
                means <strong className="text-zinc-200">there is no undo</strong>: read a prompt
                before changing it, and carry forward what you are not editing.
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Generated code follows the same rule. Each run appends a commit pointing at its
                parent and at the version that produced it. Re-running never rewrites an earlier
                commit.
              </p>
            </div>

            <div className={panel}>
              <h3 className="text-sm font-semibold text-zinc-200">Keys carry their creator</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Anything done with an API key is credited to{" "}
                <strong className="text-zinc-200">whoever created that key</strong>, because the
                server knows which key authenticated, not who is at the keyboard. A shared key
                makes the whole team&apos;s history read as one person&apos;s work.
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                So mint your own. A key is shown once — only its hash is stored — reaches exactly
                one workspace, and acts as an editor there. Work done in the browser is credited
                to whoever is signed in, which is why the web app never has this problem.
              </p>
            </div>
          </div>

          <h3 className="mt-6 text-sm font-semibold text-zinc-200">Roles</h3>
          <Rows
            head={["Role", "Can", "Cannot"]}
            rows={[
              [
                "OWNER",
                "Everything: members, all keys, deleting the workspace.",
                "Be the last owner and leave — a workspace must always keep one.",
              ],
              [
                "EDITOR",
                "Read and write prompts, delete a prompt, mint and revoke their own key.",
                "Manage members, or see anyone else's keys.",
              ],
              ["VIEWER", "Read prompts, history and comparisons.", "Write anything, or hold a key."],
            ]}
          />

          <h3 className="mt-6 text-sm font-semibold text-zinc-200">Two things behave differently</h3>
          <Rows
            head={["Feature", "Behaviour"]}
            rows={[
              [
                "generate",
                "Generating code from a prompt is disabled outside development, so a hosted instance cannot spend API credit. Reading past commits works everywhere.",
              ],
              [
                "run",
                "Running a prompt is not restricted that way — it works on a deployment, but answers 503 unless the app can reach a configured provider. A provider on your own machine is not reachable from a cloud host.",
              ],
              [
                "delete",
                "Deleting a prompt is the one irreversible action. Its versions and generated-code history go with it. Requires editor rights.",
              ],
            ]}
          />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section
          id="cli"
          title="Command line"
          lead={
            <>
              Run as <Code>pops</Code> if it is on your PATH, <Code>node pops.mjs</Code> if you
              downloaded the single file, or <Code>bun run pops</Code> inside a checkout. A prompt
              can be named by id, by a 6+ character id prefix, or by part of its title.
            </>
          }
        >
          <h3 className="mt-5 text-sm font-semibold text-zinc-200">Workflow</h3>
          <Rows
            head={["Command", "What it does"]}
            rows={[
              ["whoami", "The key, its workspace, and who writes are attributed to."],
              ["workspaces", "Workspaces you can reach."],
              ["prompts", "List prompts, newest first. --workspace to narrow."],
              ["show <prompt>", "A prompt's current version and its variables."],
              ["new --title T --body B", "Create a prompt. --file reads the body from a file."],
              ["edit <prompt>", "Append a new version. --title, --tags, --note, --file."],
              ["history <prompt> [v1..v2]", "Version history, or a diff between two versions."],
              [
                "run <prompt>",
                "Send the prompt to the model and print the reply. Works anywhere, but needs a provider this app can reach.",
              ],
              ["generate <prompt>", "Generate code and commit it. Development only. -m for a message."],
              ["log <prompt>", "The generated-code commit log."],
              ["commit <prompt> [c2]", "One commit: files and metadata. --diff, --file."],
            ]}
          />

          <h3 className="mt-6 text-sm font-semibold text-zinc-200">Snapshots and agent runs</h3>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
            A snapshot is a branch inside a workspace. It records a baseline of your project&apos;s
            files; a push records the diff since that baseline as a run. Pushing reaches no model,
            so it works against a deployed instance. The branch and its runs live in the workspace;
            the baseline stays in your project&apos;s <Code>.pops</Code> directory.
          </p>
          <Rows
            head={["Command", "What it does"]}
            rows={[
              ["snapshot [name]", "Choose a workspace, name a branch, baseline this project."],
              ["snapshot delete <name>", "Forget the baseline, and the branch if unused."],
              ["snapshot archive <name>", "Retire a branch, keeping its runs readable."],
              ["snapshot unarchive <name>", "Bring a retired branch back."],
              ["snapshots", "This workspace's branches and their drift. --archived to include retired."],
              ["status", "What has changed since the active baseline. --diff for the hunks."],
              ["push --prompt \"…\"", "Record the diff as a run. --agent, --snapshot."],
              ["agent <claude|codex> \"task\"", "Run the agent here, then record the run and its token usage. --model."],
              ["restore <r7>", "Put a run's pre-run files back. --yes to skip the prompt."],
              ["restore --watch --yes", "Keep applying restores requested from the website."],
            ]}
          />

          <h3 className="mt-6 text-sm font-semibold text-zinc-200">Authentication and keys</h3>
          <Rows
            head={["Command", "What it does"]}
            rows={[
              ["auth login --email you@…", "Sign in with your password. Needed for the keys commands."],
              ["auth login --key pops_…", "Store a key you already have. Add --url to pin the instance."],
              ["auth status", "Where the CLI points and what it holds."],
              ["auth logout", "Forget the stored key and session."],
              ["keys", "List the keys you can see in this workspace."],
              ["keys create", "Mint a key and print it once. --name, and --save to store it."],
              ["keys revoke <prefix|name>", "Revoke a key, keeping it on the record."],
            ]}
          />

          <h3 className="mt-6 text-sm font-semibold text-zinc-200">Options worth knowing</h3>
          <Rows
            head={["Option", "What it does"]}
            rows={[
              ["--workspace <slug|id>", "Which workspace to act in."],
              ["--root <path>", "Project directory for the run commands. Defaults to the current one."],
              ["-v, --var name=value", "Fill a variable. Repeat for several."],
              ["--diff", "Show a diff against the previous version or commit."],
              ["--json", "Print the raw API response."],
              ["--url <url>", "Override the app URL for this call."],
              ["--key <key>", "Override the API key for this call."],
              ["--yes", "Do not ask before overwriting files or deleting a baseline."],
            ]}
          />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section
          id="shell"
          title="The interactive shell"
          lead={
            <>
              Running <Code>pops</Code> with no arguments in a terminal opens a shell that browses a
              workspace the way <Code>psql</Code> browses a database. Any command above also works
              inside it.
            </>
          }
        >
          <Rows
            head={["Command", "What it does"]}
            rows={[
              ["\\?", "The command list. \\h for the pops reference."],
              ["\\c [workspace]", "Connect to a workspace."],
              ["\\conninfo", "App, credential, workspace, role."],
              ["\\l", "Workspaces. \\l+ adds their ids."],
              ["\\du", "Members of this workspace and their roles."],
              ["\\dk", "API keys you can see in this workspace."],
              ["\\dp", "Prompts. \\dp+ adds tags; accepts a pattern."],
              ["\\ds", "Snapshots and local drift. \\ds+ includes archived."],
              ["\\dr [rN]", "Agent runs, or one run's files."],
              ["\\d <prompt>", "Describe a prompt in full."],
              ["\\dv <prompt> [vN]", "Version history, or one version."],
              ["\\dc <prompt> [cN]", "Code commits, or one commit."],
              ["\\sv <prompt> [vN]", "Print a version's body."],
              ["\\x", "Expanded output: one field per line."],
              ["\\timing", "Time every command."],
              ["\\q", "Quit. Ctrl-D also works."],
            ]}
          />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section
          id="tools"
          title="Editor tools"
          lead={
            <>
              What an agent gets over MCP. Running a prompt against a model and anything
              administrative are deliberately absent: a key acts as an editor, and the calling
              agent already has its own model.
            </>
          }
        >
          <Rows
            head={["Tool", "What it does"]}
            rows={[
              ["list_prompts", "id, title, version count, workspace."],
              ["get_prompt", "Current body, tags, variables, and version history."],
              ["create_prompt", "Saves a new prompt."],
              ["append_version", "Appends a version. Fields you leave out carry forward."],
              ["compose", "Fills in variables and returns the text. Stores nothing."],
            ]}
          />
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-500">
            <Code>append_version</Code> never edits a version in place and cannot be undone, so read
            the prompt first and carry forward what you are not changing.
          </p>
        </Section>
      </div>
    </main>
  );
}
