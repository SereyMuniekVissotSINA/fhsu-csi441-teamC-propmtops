"use client";

import { useState } from "react";
import Link from "next/link";

import { Block, Code } from "@/components/terminal-block";
import { cn } from "@/lib/utils";
import { field } from "@/lib/ui";

// "How to connect": the editor (MCP) setup guide. It lives on
// /dashboard/connect, so only signed-in users with an account see it — the
// steps need a workspace and an API key, which only an account can have.
//
// Ordered for the person who has never done this before, which is not the
// order the page grew in. A new user needs two values and one paste:
//
//   1. a workspace API key, which is one button on their dashboard
//   2. an editor config that runs the server with `npx` after publication
//   3. a way to tell whether it worked
//
// Running the server from a checkout is the contributor's path, not the
// newcomer's — it needs bun, a clone, and (locally) a database — so it moved
// into a disclosure below. It used to be steps 1 and 3, which meant the first
// instruction a new user read was "clone this repo", for a step they do not
// need at all.
//
// A client component because of the clipboard and the live-templated config:
// the URL and the API key are typed in here and substituted into the JSON, so
// what gets copied is the reader's own config rather than a snippet they have
// to hand-edit and get wrong.
//
// Every value here is the real contract, not an illustration:
//   - the publishable server is `promptops-mcp`, built from `src/mcp`
//   - from a checkout it is `src/mcp/index.ts`, launched with `bun`, over stdio
//   - credentials come from `POPS_URL` and `POPS_API_KEY`, the names
//     `src/cli/config.ts` reads — never from `.env`
// Keep this in step with `.vscode/mcp.json`, `packages/mcp/README.md` and the
// README if any of that moves.
//
// The target host comes from `appUrl` — the origin this page was served from —
// not a constant, so a reader on the deployment is handed the deployment's
// address. It stays editable because the two cases cross: someone developing
// locally may well want their editor pointed at the hosted instance.
//
// Colours are the shared zinc/emerald utilities on purpose. `globals.css`
// retints that ramp per theme (including `--color-white`), so these classes
// follow the theme without naming it — do not swap them for literal hex.

type Platform = "macos" | "windows";

/**
 * Per-platform specifics. `samplePath` is only an input placeholder; Node's
 * `homedir()` backs the credentials path on both platforms, which is why
 * Windows gets a `.config` folder under the user profile rather than AppData.
 */
const PLATFORMS: Record<
  Platform,
  { label: string; samplePath: string; configPath: string; shell: string }
> = {
  macos: {
    label: "macOS / Linux",
    samplePath: "/Users/you/Prompt_Ops",
    configPath: "~/.config/promptops/config.json",
    shell: "Terminal",
  },
  windows: {
    label: "Windows",
    samplePath: "C:\\Users\\you\\Prompt_Ops",
    configPath: "%USERPROFILE%\\.config\\promptops\\config.json",
    shell: "PowerShell",
  },
};

/**
 * Where the standalone `pops` build is published.
 *
 * `/releases/latest/download/<asset>` is GitHub's own redirect to the newest
 * release's asset, so this link does not have to be revised for each version —
 * but it 404s until a release carrying `pops.mjs` exists.
 */
const REPO_URL = "https://github.com/SereyMuniekVissotSINA/fhsu-csi441-teamC-propmtops";
const POPS_DOWNLOAD = `${REPO_URL}/releases/latest/download/pops.mjs`;

const TOOLS = [
  ["list_prompts", "id, title, version count, workspace"],
  ["get_prompt", "current body, tags, {{variables}}, version history"],
  ["create_prompt", "saves a new prompt from the editor"],
  ["append_version", "appends a version; omitted fields carry forward"],
  ["compose", "fills {{variables}} and returns the text — stores nothing"],
] as const;

/** Trailing slashes break nothing here, but `${url}${path}` in the CLI's
 * client would double the separator, so normalize before printing. */
function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

/**
 * Whether the target is this machine, which decides whether the checkout path
 * says "start the app" or "the app is already up". Parsed rather than
 * string-matched so `http://127.0.0.1:3000` and a bare `[::1]` are not
 * mistaken for a deployment.
 */
function isLocalTarget(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return ["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0"].includes(hostname);
  } catch {
    // Mid-typing, an incomplete URL is not yet anything; treat it as remote so
    // the guide does not flip to local instructions on every keystroke.
    return false;
  }
}

/** Shared styling for the small all-caps label above each control. */
const controlLabel =
  "mb-2 block text-[0.75rem] tracking-[0.09em] text-zinc-500 uppercase";

const disclosure = "mt-10 border-t border-zinc-800/70 pt-6";

const disclosureSummary =
  "flex min-h-11 cursor-pointer list-none items-center gap-2 text-[0.9rem] font-medium text-zinc-300 transition hover:text-white";

export function SetupGuide({ appUrl }: { appUrl: string }) {
  const [platform, setPlatform] = useState<Platform>("macos");
  const [projectPath, setProjectPath] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [url, setUrl] = useState(appUrl);

  const chosen = PLATFORMS[platform];
  const path = projectPath.trim() || chosen.samplePath;
  const key = apiKey.trim() || "pops_your_key_here";
  // Falls back to the serving origin so clearing the field cannot produce a
  // config with an empty `POPS_URL`, which fails as a confusing fetch error.
  const target = stripTrailingSlash(url.trim()) || appUrl;
  const local = isLocalTarget(target);

  // Built as objects and serialized, so a Windows path's backslashes are
  // escaped correctly instead of producing JSON that will not parse.
  const npxConfig = JSON.stringify(
    {
      servers: {
        "prompt-ops": {
          type: "stdio",
          command: "npx",
          args: ["-y", "promptops-mcp"],
          env: { POPS_URL: target, POPS_API_KEY: key },
        },
      },
    },
    null,
    2,
  );

  const checkoutConfig = JSON.stringify(
    {
      servers: {
        "prompt-ops": {
          type: "stdio",
          command: "bun",
          args: ["src/mcp/index.ts"],
          cwd: path,
          env: { POPS_URL: target, POPS_API_KEY: key },
        },
      },
    },
    null,
    2,
  );

  // One command that proves the three moving parts at once: node can fetch the
  // package, the URL resolves, and the key is accepted. Shell syntax differs,
  // so it follows the platform toggle rather than assuming a POSIX shell.
  const verifyCommand =
    platform === "windows"
      ? `$env:POPS_URL="${target}"; $env:POPS_API_KEY="${key}"; npx -y promptops-mcp`
      : `POPS_URL=${target} POPS_API_KEY=${key} npx -y promptops-mcp`;

  // A local target owns its own database, so it needs migrating and starting.
  // A deployment already did both; all that is needed locally is the checkout
  // the editor launches the MCP server from.
  const checkoutCommands = local
    ? ["bun install", "bun run db:migrate", "bun run dev"].join("\n")
    : "bun install";

  // The no-checkout route for the CLI: one file, run with node.
  //
  // `curl.exe` on Windows rather than `curl`, because PowerShell 5.1 aliases
  // `curl` to Invoke-WebRequest, which takes entirely different flags — the
  // plain form fails there with a confusing parameter error.
  const downloadCommands = [
    platform === "windows"
      ? `curl.exe -L -o pops.mjs ${POPS_DOWNLOAD}`
      : `curl -L -o pops.mjs ${POPS_DOWNLOAD}`,
    `node pops.mjs auth login --key ${key} --url ${target}`,
    "node pops.mjs whoami",
  ].join("\n");

  // So `pops` reads as a command rather than `node pops.mjs` every time.
  const aliasCommand =
    platform === "windows"
      ? "function pops { node C:\\path\\to\\pops.mjs @args }"
      : "alias pops='node /path/to/pops.mjs'";

  // `--url` on the login, not just the key: it is what pins the stored config
  // to this host. Without it the CLI keeps whatever it pointed at before —
  // possibly localhost — and a key minted here fails against the wrong one.
  const cliCommands = [
    `bun run pops auth login --email you@example.com --url ${target}`,
    'bun run pops keys create --name "my editor" --save',
    "bun run pops whoami",
  ].join("\n");

  const steps = [
    {
      heading: "Get a workspace API key",
      body: (
        <>
          On your{" "}
          <Link href="/dashboard" className="text-emerald-400 underline hover:text-emerald-300">
            dashboard
          </Link>
          , use <strong className="text-zinc-200">Generate API key</strong>, then paste it in
          the field above. It is shown once — only its hash is stored — so copy it before
          closing the panel. Editors and owners can mint their own; a{" "}
          <strong className="text-zinc-200">viewer</strong> cannot, since a key can write.
          Mint your own rather than borrowing one — whatever is done with a key is credited to
          whoever created it.
        </>
      ),
      aside: (
        <>
          A key reaches exactly one workspace and acts as an{" "}
          <strong className="text-zinc-200">editor</strong> there: it can read and write
          prompts, and it can never manage members, mint another key, or delete a prompt. It is
          also only valid on the instance that issued it, so mint it on <Code>{target}</Code> —
          a key from elsewhere answers <Code>API key is not valid</Code> here.
        </>
      ),
    },
    {
      heading: "Add the server to your editor",
      body: (
        <>
          After <Code>promptops-mcp</Code> is published to npm, paste this into your MCP
          client&apos;s config. Nothing to clone and no database — <Code>npx</Code> fetches
          the server, so{" "}
          <strong className="text-zinc-200">Node 20+ is the only requirement</strong>.{" "}
          <Code>-y</Code> skips the install prompt, and it is cached after the first run.
        </>
      ),
      aside: (
        <>
          Keeping the key out of a file you might commit: VS Code and Cursor can hold it in
          secret storage with a <Code>promptString</Code> input — this repo&apos;s{" "}
          <Code>.vscode/mcp.json</Code> is set up that way already, so if you work in this
          checkout, run{" "}
          <strong className="text-zinc-200">MCP: List Servers → prompt-ops → Start</strong>{" "}
          instead of pasting anything.
        </>
      ),
      block: (
        <Block
          title="mcp.json"
          hint={`stdio transport, no checkout required — talks to ${target}`}
          code={npxConfig}
          label="MCP configuration"
        />
      ),
    },
    {
      heading: "Restart your editor and check it",
      body: (
        <>
          Reload the editor so it launches the server, then ask your agent to list your
          prompts — it should answer with this workspace&apos;s library. An empty list means
          it connected and the workspace has no prompts yet, which is not an error.
        </>
      ),
      aside: (
        <>
          To check without the editor, run the command opposite. It prints the host it is
          talking to on stderr and then waits for a client, so{" "}
          <Code>[prompt-ops mcp] v0.1.0 → {target}</Code> means the package, the URL and the
          key are all good. Press <Code>Ctrl+C</Code> to stop it.
        </>
      ),
      block: (
        <Block
          title={chosen.shell}
          hint="Prints where it points, then waits — that is a healthy server, not a hang."
          code={verifyCommand}
          label="verification command"
          prompt
        />
      ),
    },
  ];

  return (
    <section id="connect" className="font-system scroll-mt-8 py-10">
      <div className="mx-auto max-w-[1200px] px-6">
        <h1 className="max-w-[850px] text-[clamp(1.75rem,3vw,2.2rem)] leading-[1.14] font-[650] tracking-[-0.035em] text-white">
          How to connect with Prompt Ops
        </h1>
        <p className="mt-5 max-w-[710px] text-[1.075rem] leading-[1.7] text-zinc-400">
          Prompt Ops ships an MCP server, so an editor agent can list prompts, read one, save a
          new one and append versions without leaving the editor. Three steps, and the only
          thing you install is Node. Fill in your key below and every command and config on
          this page fills itself in.
        </p>

        {/* The two values that end up in the config, plus the platform the
            commands are written for. Everything else on the page derives from
            these, so they sit above the steps that use them. */}
        <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-5">
          <label className="min-w-72 flex-1">
            <span className={controlLabel}>Workspace API key</span>
            <input
              className={cn(field, "font-system-mono rounded-[5px] text-[0.875rem]")}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="pops_your_key_here"
              spellCheck={false}
              autoComplete="off"
              aria-label="Workspace API key beginning pops_"
            />
          </label>

          <label className="min-w-72 flex-1">
            <span className={controlLabel}>App URL</span>
            <input
              className={cn(field, "font-system-mono rounded-[5px] text-[0.875rem]")}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={appUrl}
              spellCheck={false}
              inputMode="url"
              aria-label="URL of the Prompt Ops instance to connect to"
            />
            <span className="mt-1.5 block text-[0.8rem] leading-[1.5] text-zinc-500">
              Prefilled with the address you are reading this on.
            </span>
          </label>

          <div>
            <span className={controlLabel}>Commands for</span>
            <div className="flex gap-1">
              {(Object.keys(PLATFORMS) as Platform[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPlatform(option)}
                  aria-pressed={option === platform}
                  className={
                    option === platform
                      ? "rounded-[5px] bg-zinc-800 px-3 py-2 text-[0.9rem] text-white"
                      : "rounded-[5px] px-3 py-2 text-[0.9rem] text-zinc-400 transition hover:text-white"
                  }
                >
                  {PLATFORMS[option].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ol className="mt-10 space-y-10">
          {steps.map((step, index) => (
            <li key={step.heading} className="grid gap-5 lg:grid-cols-[22rem_1fr] lg:gap-10">
              <div>
                <h2 className="text-[1.075rem] font-[650] tracking-[-0.02em] text-zinc-100">
                  <span className="text-zinc-600">{index + 1}.</span> {step.heading}
                </h2>
                <p className="mt-3 text-[0.95rem] leading-[1.65] text-zinc-400">{step.body}</p>
                {/* The caveats, kept out of the instruction itself so the thing
                    to do stays one short paragraph. */}
                <p className="mt-3 text-[0.85rem] leading-[1.6] text-zinc-500">{step.aside}</p>
              </div>
              {/* Step 1 has no command of its own — the key comes from a button
                  on the dashboard — so the column is simply empty there. */}
              <div className="min-w-0">{step.block ?? null}</div>
            </li>
          ))}
        </ol>

        {/* The contributor's path. A disclosure because it is a different job:
            running the server from source, with bun, against a local app. */}
        <details className={disclosure}>
          <summary className={disclosureSummary}>
            <span aria-hidden="true" className="text-zinc-600">
              ▸
            </span>
            Run it from a checkout instead
          </summary>

          <p className="mt-4 max-w-[710px] text-[0.95rem] leading-[1.65] text-zinc-400">
            Only needed if you are working on Prompt Ops itself, or want the server running from
            source. It is the same five tools either way.{" "}
            {local ? (
              <>
                You are pointed at <Code>{target}</Code>, so the app has to be running locally:
                that needs <Code>DATABASE_URL</Code> and <Code>AUTH_SECRET</Code> in{" "}
                <Code>.env</Code>, and <Code>bun run dev</Code> left up in its own terminal.
              </>
            ) : (
              <>
                You are pointed at <Code>{target}</Code>, which already holds the database and
                secrets — so there is nothing to start and no <Code>.env</Code> to fill in. The
                checkout is only what your editor launches the server from.
              </>
            )}
          </p>

          <label className="mt-6 block max-w-md">
            <span className={controlLabel}>Project folder</span>
            <input
              className={cn(field, "font-system-mono rounded-[5px] text-[0.875rem]")}
              value={projectPath}
              onChange={(event) => setProjectPath(event.target.value)}
              placeholder={chosen.samplePath}
              spellCheck={false}
              aria-label="Absolute path to your Prompt_Ops checkout"
            />
          </label>

          <div className="mt-6 grid gap-5 lg:grid-cols-2 lg:gap-6">
            <Block
              title={chosen.shell}
              hint={
                local
                  ? "Same commands on both platforms — bun smooths over the shell differences."
                  : "Run this inside your clone of the repo."
              }
              code={checkoutCommands}
              label="checkout setup commands"
              prompt
            />
            <Block
              title="mcp.json (from source)"
              hint={`launched with bun from ${path}`}
              code={checkoutConfig}
              label="MCP configuration from a checkout"
            />
          </div>

        </details>

        {/* The terminal workflow, which is a different job from wiring up an
            editor — and the only route to snapshots, runs and restores, none
            of which the MCP server exposes. Two ways in, because an outside
            user has no checkout to run it from. */}
        <details className={disclosure}>
          <summary className={disclosureSummary}>
            <span aria-hidden="true" className="text-zinc-600">
              ▸
            </span>
            Use the <span className="font-system-mono">pops</span> CLI in a terminal
          </summary>

          <p className="mt-4 max-w-[710px] text-[0.95rem] leading-[1.65] text-zinc-400">
            The CLI does what the editor tools deliberately do not: <Code>snapshot</Code>,{" "}
            <Code>push</Code> and <Code>restore</Code> for agent runs, plus an interactive
            shell. There is nothing to install from a package manager — the CLI&apos;s own
            package is private and its entry point is TypeScript that only bun runs, which is
            why a bare <Code>pops</Code> command does not exist on a fresh machine.
          </p>

          <h3 className="mt-6 text-[0.95rem] font-[650] text-zinc-200">
            Without a checkout &mdash; one file, Node 20+
          </h3>
          <p className="mt-2 max-w-[710px] text-[0.9rem] leading-[1.6] text-zinc-400">
            The whole CLI is bundled into a single file and attached to a{" "}
            <a
              className="text-emerald-400 hover:underline"
              href={`${REPO_URL}/releases`}
              target="_blank"
              rel="noreferrer"
            >
              GitHub release
            </a>
            . Download it and run it with <Code>node</Code> &mdash; no bun, no clone, no npm
            account. Built by <Code>bun run pops:build</Code>, so the link 404s until a release
            carrying <Code>pops.mjs</Code> has been attached.
          </p>
          <div className="mt-4 max-w-3xl">
            <Block
              title={chosen.shell}
              hint={`Stores the key and ${target} together, owner-readable only.`}
              code={downloadCommands}
              label="download and sign in commands"
              prompt
            />
          </div>
          <p className="mt-3 max-w-[710px] text-[0.85rem] leading-[1.6] text-zinc-500">
            Typing <Code>node pops.mjs</Code> every time gets old; this makes{" "}
            <Code>pops</Code> a command for the session.
          </p>
          <div className="mt-2 max-w-3xl">
            <Block title={chosen.shell} code={aliasCommand} label="alias command" prompt />
          </div>

          <h3 className="mt-8 text-[0.95rem] font-[650] text-zinc-200">
            From a checkout &mdash; <span className="font-system-mono">bun run pops</span>
          </h3>
          <p className="mt-2 max-w-[710px] text-[0.9rem] leading-[1.6] text-zinc-400">
            Inside a clone the CLI runs through bun, and it can mint the key for you instead of
            the dashboard button. <Code>--save</Code> writes the key <em>and</em> the URL to{" "}
            <Code>{chosen.configPath}</Code>, which is where both the CLI and the MCP server
            look when no environment variable is set. It does not belong in <Code>.env</Code>.
          </p>
          <div className="mt-4 max-w-3xl">
            <Block title={chosen.shell} code={cliCommands} label="API key commands" prompt />
          </div>
        </details>

        {/* Reference material rather than part of the three steps someone
            follows the first time. */}
        <details className={disclosure}>
          <summary className={disclosureSummary}>
            <span aria-hidden="true" className="text-zinc-600">
              ▸
            </span>
            The five tools an agent gets
          </summary>
          <dl className="mt-4 space-y-2.5 text-[0.95rem]">
            {TOOLS.map(([name, description]) => (
              <div key={name} className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="font-system-mono text-[0.8rem] text-emerald-400 sm:w-40 sm:shrink-0 sm:pt-1">
                  {name}
                </dt>
                <dd className="leading-[1.65] text-zinc-400">{description}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 max-w-[710px] text-[0.85rem] leading-[1.6] text-zinc-500">
            Running a prompt against a model and anything administrative are deliberately
            absent: a workspace key acts as an editor, and the calling agent already has its
            own model.
          </p>
        </details>
      </div>
    </section>
  );
}
