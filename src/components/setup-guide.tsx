"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ChartColumn,
  CircleCheck,
  Download,
  Info,
  KeyRound,
  Layers,
  LifeBuoy,
  Plug,
  TriangleAlert,
  Wrench,
} from "lucide-react";

import { Block, Code } from "@/components/terminal-block";
import { cn } from "@/lib/utils";
import { field } from "@/lib/ui";

// "How to connect": how a user of the deployed app connects their AI agent.
// Behind sign-in at /dashboard/connect, because every step needs a key.
//
// Nothing here involves the repository. The two pieces a user needs are both
// served by this app:
//
//   - the MCP server, hosted at `/api/mcp` — an agent connects with the URL
//     and a workspace key, nothing installed
//   - the `pops` CLI, one file at `/pops.mjs` (built from `src/cli` on every
//     deploy) — run with Node, it records agent runs and their tokens
//
// The steps, in the order a new user walks them:
//
//   1. get a key
//   2. connect the agent (one command or one JSON file per agent)
//   3. check it
//   4. install `pops` (download, shortcut, sign in)
//   5. run the agent: `pops agent claude|codex "task"`; Copilot and Cursor get
//      the by-hand loop, because they live inside their editors
//   6. token analytics — automatic with `pops agent`
//
// A client component because of the clipboard and live templating: the key,
// platform, agent and task picked at the top are substituted into every
// command, so what gets copied is the reader's own command.
//
// Colours are the shared zinc/emerald/amber utilities on purpose: `globals.css`
// retints those ramps per theme. Amber is used at 300/900/950 only — the steps
// retinted for the light theme.

type Platform = "windows" | "macos";
type AgentId = "claude" | "codex" | "copilot" | "cursor";

const PLATFORMS: Record<Platform, { label: string; shell: string }> = {
  windows: { label: "Windows", shell: "PowerShell" },
  macos: { label: "macOS / Linux", shell: "Terminal" },
};

// `cli` is the name `pops agent` takes. Copilot and Cursor live inside their
// editors, so pops cannot start them — their runs are recorded around them by
// hand, and their token counts are not available to outside tools.
const AGENTS: Record<
  AgentId,
  { label: string; pushName: string; cli: "claude" | "codex" | null; modelExample: string }
> = {
  claude: { label: "Claude Code", pushName: "claude-code", cli: "claude", modelExample: "sonnet" },
  codex: { label: "Codex", pushName: "codex", cli: "codex", modelExample: "gpt-5.6-sol" },
  copilot: { label: "VS Code Copilot", pushName: "copilot", cli: null, modelExample: "" },
  cursor: { label: "Cursor", pushName: "cursor", cli: null, modelExample: "" },
};

const TOOLS = [
  ["list_prompts", "id, title, version count, workspace"],
  ["get_prompt", "current body, tags, {{variables}}, version history"],
  ["create_prompt", "saves a new prompt from the editor"],
  ["append_version", "appends a version; omitted fields carry forward"],
  ["compose", "fills {{variables}} and returns the text — stores nothing"],
] as const;

const TROUBLE = [
  ["The agent doesn't see prompt-ops", "Restart the agent or editor after adding it. In VS Code, start it from MCP: List Servers."],
  ["API key is not valid", "Generate a new key on your dashboard — a revoked or mistyped key is refused — then update it in step 2 and step 4."],
  ["pops is not recognized", "The shortcut loads when a terminal opens. Open a new terminal window."],
  ["node is not recognized", "Install Node.js 20 or newer from nodejs.org, then open a new terminal."],
  ["pops agent: not installed", "Install Claude Code or Codex and sign in to it once, so pops can start it."],
  ["Nothing changed / empty run", "Edits under node_modules, dist, .next or build are ignored on purpose, and so are binary files."],
] as const;

const SECTIONS = [
  ["key", "Get an API key"],
  ["mcp", "Connect your agent"],
  ["check", "Check the connection"],
  ["install", "Install pops"],
  ["run", "Run your agent"],
  ["tokens", "Token usage"],
  ["help", "Troubleshooting"],
] as const;

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

// --- Small building blocks ----------------------------------------------------

const controlLabel = "mb-2 block text-[0.75rem] font-medium tracking-[0.08em] text-zinc-500 uppercase";
const linkClass = "text-emerald-400 underline-offset-2 hover:underline";

/** Pressed-button switcher, used for platform and agent. */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-lg border border-zinc-800 bg-zinc-900/50 p-1"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={cn(
            "min-h-9 rounded-md px-3.5 text-[0.875rem] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400",
            option.id === value ? "bg-zinc-800 font-medium text-white" : "text-zinc-400 hover:text-white",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Note({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  const Icon = tone === "warn" ? TriangleAlert : Info;
  return (
    <div
      className={cn(
        "flex gap-3 rounded-lg border px-4 py-3 text-[0.9rem] leading-[1.65]",
        tone === "warn"
          ? "border-amber-900/70 bg-amber-950/30 text-amber-300"
          : "border-zinc-800 bg-zinc-900/40 text-zinc-400",
      )}
    >
      <Icon aria-hidden="true" className="mt-[0.2rem] h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** One numbered step on the timeline. */
function Step({
  id,
  n,
  icon: Icon,
  title,
  intro,
  last = false,
  children,
}: {
  id: string;
  n: number;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  title: string;
  intro: ReactNode;
  last?: boolean;
  children?: ReactNode;
}) {
  return (
    <li id={id} className="relative scroll-mt-24 pl-14 sm:pl-16">
      {/* The rail joining this step's badge to the next one. */}
      {!last ? (
        <span aria-hidden="true" className="absolute top-12 -bottom-12 left-5 w-px bg-zinc-800" />
      ) : null}
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 flex h-10 w-10 items-center justify-center rounded-full border border-emerald-900 bg-emerald-950/50 text-[0.95rem] font-semibold text-emerald-400"
      >
        {n}
      </span>

      <div className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1">
        <Icon aria-hidden="true" className="h-[1.05rem] w-[1.05rem] text-zinc-500" />
        <h2 className="text-[1.2rem] font-[650] tracking-[-0.02em] text-white">{title}</h2>
      </div>
      <div className="mt-2 max-w-[70ch] text-[0.98rem] leading-[1.7] text-zinc-400">{intro}</div>
      {children ? <div className="mt-5 space-y-4">{children}</div> : null}
    </li>
  );
}

/** A lettered sub-step inside a step: short instruction, then its command. */
function SubStep({ letter, title, children }: { letter: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 sm:p-5">
      <p className="flex items-baseline gap-3 text-[0.95rem] font-medium text-zinc-200">
        <span className="font-system-mono text-[0.8rem] text-emerald-400">{letter}</span>
        <span>{title}</span>
      </p>
      {children ? <div className="mt-3 space-y-3">{children}</div> : null}
    </div>
  );
}

/** A collapsed extra, for the path most readers do not need. */
function More({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-3">
      <summary className="cursor-pointer list-none text-[0.9rem] text-zinc-300 marker:hidden">
        <span className="mr-2 inline-block text-zinc-600 transition group-open:rotate-90">▸</span>
        {summary}
      </summary>
      <div className="mt-4 space-y-4">{children}</div>
    </details>
  );
}

// --- The page -----------------------------------------------------------------

export function SetupGuide({
  appUrl,
  initialPlatform = "macos",
}: {
  appUrl: string;
  /** Guessed by the page from the request's user agent, so most readers start on their own OS. */
  initialPlatform?: Platform;
}) {
  const [platform, setPlatform] = useState<Platform>(initialPlatform);
  const [agent, setAgent] = useState<AgentId>("claude");
  const [apiKey, setApiKey] = useState("");
  const [task, setTask] = useState("");

  const os = PLATFORMS[platform];
  const chosen = AGENTS[agent];
  const key = apiKey.trim() || "pops_your_key_here";
  const site = stripTrailingSlash(appUrl);
  const mcpUrl = `${site}/api/mcp`;
  // Double quotes would end the shell string the task is placed in.
  const ask = (task.trim() || "Add an ingredients section to the homepage").replace(/"/g, "'");

  // --- Step 2: connect --------------------------------------------------------
  const auth = { Authorization: `Bearer ${key}` };
  const mcp: Record<AgentId, { title: string; where: string; code: string; prompt: boolean; then: ReactNode }> = {
    claude: {
      title: os.shell,
      where: "Run once — it's then available in every project.",
      code: [
        `claude mcp add --transport http --scope user prompt-ops ${mcpUrl} --header "Authorization: Bearer ${key}"`,
        "claude mcp list",
      ].join("\n"),
      prompt: true,
      then: (
        <>
          <Code>claude mcp list</Code> should show <Code>prompt-ops</Code> as connected.
        </>
      ),
    },
    codex: {
      title: os.shell,
      where: "Saves your key in an environment variable, then tells Codex to read it from there.",
      code: (platform === "windows"
        ? [`setx POPS_API_KEY "${key}"`, `$env:POPS_API_KEY = "${key}"`]
        : [`echo 'export POPS_API_KEY="${key}"' >> ~/.zshrc`, `export POPS_API_KEY="${key}"`]
      )
        .concat([
          `codex mcp add prompt-ops --url ${mcpUrl} --bearer-token-env-var POPS_API_KEY`,
          "codex mcp list",
        ])
        .join("\n"),
      prompt: true,
      then: (
        <>
          <Code>codex mcp list</Code> should list <Code>prompt-ops</Code>. Open a new terminal before
          starting Codex so it sees the key.
        </>
      ),
    },
    copilot: {
      title: ".vscode/mcp.json",
      where: "Create this file in the project you open in VS Code.",
      code: JSON.stringify(
        { servers: { "prompt-ops": { type: "http", url: mcpUrl, headers: auth } } },
        null,
        2,
      ),
      prompt: false,
      then: (
        <>
          Then <strong className="text-zinc-200">Ctrl+Shift+P → MCP: List Servers → prompt-ops → Start</strong>, and
          switch Copilot Chat to <strong className="text-zinc-200">Agent</strong> mode. Keep this file out of git — it
          holds your key.
        </>
      ),
    },
    cursor: {
      title: "~/.cursor/mcp.json",
      where: "Global for every project. Use .cursor/mcp.json inside a project for that project only.",
      code: JSON.stringify({ mcpServers: { "prompt-ops": { url: mcpUrl, headers: auth } } }, null, 2),
      prompt: false,
      then: (
        <>
          Then open <strong className="text-zinc-200">Settings → MCP</strong> and turn{" "}
          <Code>prompt-ops</Code> on.
        </>
      ),
    },
  };
  const connect = mcp[agent];

  // --- Step 4: install pops -----------------------------------------------------
  // One file from this site, run with Node. The profile line starts with a
  // newline: appending to a profile that does not end in one would otherwise
  // glue `function pops` onto its last line.
  const installCommands =
    platform === "windows"
      ? [
          'New-Item -ItemType Directory -Force "$HOME\\.promptops" | Out-Null',
          `Invoke-WebRequest ${site}/pops.mjs -OutFile "$HOME\\.promptops\\pops.mjs"`,
          "if (!(Test-Path $PROFILE)) { New-Item -ItemType File -Path $PROFILE -Force | Out-Null }",
          `"\`nfunction pops { node '$HOME\\.promptops\\pops.mjs' @args }" | Add-Content $PROFILE`,
          ". $PROFILE",
        ].join("\n")
      : [
          `mkdir -p ~/.promptops && curl -fsSL ${site}/pops.mjs -o ~/.promptops/pops.mjs`,
          `echo 'alias pops="node ~/.promptops/pops.mjs"' >> ~/.zshrc`,
          "source ~/.zshrc",
        ].join("\n");

  const loginCommands = [`pops auth login --key ${key} --url ${site}`, "pops whoami"].join("\n");

  // --- Step 5: run ---------------------------------------------------------------
  const runByHand: Record<AgentId, ReactNode> = {
    claude: <Block title={os.shell} hint="Watch it work and approve its edits." code={`claude "${ask}"`} label="run Claude Code" prompt wrap />,
    codex: <Block title={os.shell} hint="Watch it work and approve its edits." code={`codex "${ask}"`} label="run Codex" prompt wrap />,
    copilot: (
      <ol className="list-decimal space-y-1.5 pl-5 text-[0.95rem] leading-[1.65] text-zinc-400 marker:text-zinc-600">
        <li>
          Open Copilot Chat (<strong className="text-zinc-200">Ctrl+Alt+I</strong>) and pick{" "}
          <strong className="text-zinc-200">Agent</strong> mode.
        </li>
        <li>
          Type: <Code>{ask}</Code>
        </li>
        <li>
          When it finishes, click <strong className="text-zinc-200">Keep</strong> so the edits stay on disk.
        </li>
      </ol>
    ),
    cursor: (
      <ol className="list-decimal space-y-1.5 pl-5 text-[0.95rem] leading-[1.65] text-zinc-400 marker:text-zinc-600">
        <li>
          Open the Agent panel (<strong className="text-zinc-200">Ctrl+I</strong>).
        </li>
        <li>
          Type: <Code>{ask}</Code>
        </li>
        <li>
          Click <strong className="text-zinc-200">Accept</strong> so the edits stay on disk.
        </li>
      </ol>
    ),
  };

  const manualLoop = (
    <>
      <SubStep letter="a" title="Take a baseline before the agent starts">
        <Block
          title={os.shell}
          hint="Run inside your project. It asks which workspace to use the first time."
          code={["cd path/to/your-project", "pops snapshot my-feature"].join("\n")}
          label="snapshot commands"
          prompt
          wrap
        />
      </SubStep>
      <SubStep letter="b" title={<>Run {chosen.label}</>}>
        {runByHand[agent]}
      </SubStep>
      <SubStep letter="c" title="Record the run">
        <Block
          title={os.shell}
          hint="pops status --diff shows the changes first if you want to look. Next time, repeat b → c."
          code={`pops push --prompt "${ask}" --agent ${chosen.pushName}`}
          label="push command"
          prompt
          wrap
        />
      </SubStep>
    </>
  );

  // --- Step 6 extra: usage from your own app ----------------------------------
  const usageCommand =
    platform === "windows"
      ? [
          "$body = @{",
          '  requestId = "run-001"; promptVersionId = "<version id>"',
          '  inputTokens = 1200; outputTokens = 340; tokenUnit = "tokens"',
          '  latency = @{ value = 900; unit = "ms" }',
          '  estimatedCost = @{ amount = "0.0031"; currency = "USD" }',
          '  model = "claude-sonnet-4-5"; workload = "my-app"',
          '  measuredAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")',
          "} | ConvertTo-Json",
          `Invoke-RestMethod -Method Post -Uri "${site}/api/usage" -Headers @{ Authorization = "Bearer ${key}" } -ContentType "application/json" -Body $body`,
        ].join("\n")
      : [
          `curl -X POST ${site}/api/usage \\`,
          `  -H "Authorization: Bearer ${key}" -H "Content-Type: application/json" \\`,
          `  -d '{"requestId":"run-001","promptVersionId":"<version id>",`,
          `       "inputTokens":1200,"outputTokens":340,"tokenUnit":"tokens",`,
          `       "latency":{"value":900,"unit":"ms"},`,
          `       "estimatedCost":{"amount":"0.0031","currency":"USD"},`,
          `       "model":"claude-sonnet-4-5","workload":"my-app",`,
          `       "measuredAt":"'"$(date -u +%Y-%m-%dT%H:%M:%SZ)"'"}'`,
        ].join("\n");

  const agentOptions = (Object.keys(AGENTS) as AgentId[]).map((id) => ({ id, label: AGENTS[id].label }));
  const platformOptions = (Object.keys(PLATFORMS) as Platform[]).map((id) => ({ id, label: PLATFORMS[id].label }));

  return (
    <section id="connect" className="font-system scroll-mt-8 py-10 sm:py-14">
      <div className="mx-auto max-w-6xl px-6">
        {/* ---- Header ---------------------------------------------------- */}
        <p className="inline-flex items-center gap-2 rounded-full border border-emerald-900 bg-emerald-950/40 px-3 py-1 text-[0.8rem] font-medium text-emerald-400">
          <Plug aria-hidden="true" className="h-3.5 w-3.5" />
          Setup guide · about 5 minutes
        </p>
        <h1 className="mt-5 max-w-[850px] text-[clamp(1.9rem,3.4vw,2.6rem)] leading-[1.1] font-[680] tracking-[-0.035em] text-white">
          How to Connect with Prompt Ops
        </h1>
        <p className="mt-4 max-w-[720px] text-[1.075rem] leading-[1.7] text-zinc-400">
          Connect your AI agent so it can read and save your prompts, then record every change it
          makes — and the tokens it used — on this site. Pick your computer and agent below, and
          every command fills itself in.
        </p>

        {/* How the pieces fit, so the steps have something to hang on. */}
        <div className="mt-8 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {[
            { icon: Bot, title: "Your AI agent", body: "Claude Code, Codex, Copilot or Cursor — it edits your project" },
            { icon: Plug, title: "Connected by URL + key", body: "Your agent talks to Prompt Ops over MCP; pops records its runs" },
            { icon: Layers, title: "Prompt Ops", body: "Prompts, agent runs and token analytics, shared with your team" },
          ].map((node, index) => (
            <div key={node.title} className="contents">
              {index > 0 ? (
                <div aria-hidden="true" className="hidden items-center justify-center text-zinc-600 md:flex">
                  <ArrowRight className="h-5 w-5" />
                </div>
              ) : null}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-emerald-400">
                    <node.icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <p className="font-medium text-zinc-100">{node.title}</p>
                </div>
                <p className="mt-2 text-[0.9rem] leading-[1.55] text-zinc-500">{node.body}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ---- Your details ---------------------------------------------- */}
        <div className="mt-10 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[1.05rem] font-[650] text-white">Your details</h2>
            <p className="text-[0.85rem] text-zinc-500">Stays in this page — nothing is saved or sent.</p>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <label className="block">
              <span className={controlLabel}>Workspace API key</span>
              <input
                className={cn(field, "font-system-mono text-[0.875rem]")}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="pops_your_key_here"
                spellCheck={false}
                autoComplete="off"
                aria-label="Workspace API key beginning pops_"
              />
              <span className="mt-1.5 block text-[0.8rem] text-zinc-500">
                Don&apos;t have one?{" "}
                <Link href="/dashboard" className={linkClass}>
                  Generate it on your dashboard
                </Link>
                .
              </span>
            </label>

            <label className="block">
              <span className={controlLabel}>What you will ask the agent</span>
              <input
                className={cn(field, "text-[0.9rem]")}
                value={task}
                onChange={(event) => setTask(event.target.value)}
                placeholder="Add an ingredients section to the homepage"
                aria-label="The request you will give your AI agent"
              />
              <span className="mt-1.5 block text-[0.8rem] text-zinc-500">Used in the command in step 5.</span>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-4 border-t border-zinc-800 pt-5">
            <div>
              <span className={controlLabel}>Your computer</span>
              <Segmented options={platformOptions} value={platform} onChange={setPlatform} label="Your computer" />
            </div>
            <div>
              <span className={controlLabel}>Your AI agent</span>
              <Segmented options={agentOptions} value={agent} onChange={setAgent} label="Your AI agent" />
            </div>
          </div>
        </div>

        {/* ---- Steps, with a jump list beside them on wide screens -------- */}
        <div className="mt-14 grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24">
              <p className={controlLabel}>On this page</p>
              <ol className="space-y-0.5 border-l border-zinc-800">
                {SECTIONS.map(([id, label], index) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="-ml-px flex items-center gap-2 border-l border-transparent py-1.5 pl-3 text-[0.875rem] text-zinc-500 transition hover:border-emerald-500 hover:text-zinc-200"
                    >
                      <span className="font-system-mono w-4 text-[0.75rem] text-zinc-600">
                        {index < 6 ? index + 1 : "·"}
                      </span>
                      {label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="min-w-0">
            <ol className="space-y-14">
              {/* 1 ------------------------------------------------------- */}
              <Step
                id="key"
                n={1}
                icon={KeyRound}
                title="Get a workspace API key"
                intro={
                  <>
                    On your dashboard, open a workspace and press{" "}
                    <strong className="text-zinc-200">Generate API key</strong>. It is shown once, so
                    paste it into <em>Your details</em> above before closing the panel.
                  </>
                }
              >
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/dashboard"
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-5 text-[0.9375rem] font-medium text-black transition hover:bg-emerald-400"
                  >
                    <KeyRound aria-hidden="true" className="h-4 w-4" />
                    Open the dashboard
                  </Link>
                </div>
                <Note>
                  Only a workspace <strong className="text-zinc-200">owner</strong> can generate a key
                  — otherwise ask an owner. A key reaches one workspace and can read and write its
                  prompts and runs. Keep it private, like a password.
                </Note>
              </Step>

              {/* 2 ------------------------------------------------------- */}
              <Step
                id="mcp"
                n={2}
                icon={Plug}
                title="Connect your AI agent"
                intro={
                  <>
                    Nothing to install: your agent connects to <Code>{mcpUrl}</Code> with your key, and
                    gets five tools to list, read, create and version prompts. Pick your agent:
                  </>
                }
              >
                <Segmented options={agentOptions} value={agent} onChange={setAgent} label="Your AI agent" />
                <Block
                  title={connect.title}
                  hint={connect.where}
                  code={connect.code}
                  label={`${chosen.label} MCP setup`}
                  prompt={connect.prompt}
                  wrap
                />
                <p className="text-[0.95rem] leading-[1.65] text-zinc-400">{connect.then}</p>
                <More summary="The five tools your agent gets">
                  <dl className="space-y-2 text-[0.9rem]">
                    {TOOLS.map(([name, description]) => (
                      <div key={name} className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
                        <dt className="font-system-mono text-[0.8rem] text-emerald-400 sm:w-36 sm:shrink-0 sm:pt-0.5">
                          {name}
                        </dt>
                        <dd className="leading-[1.6] text-zinc-400">{description}</dd>
                      </div>
                    ))}
                  </dl>
                </More>
              </Step>

              {/* 3 ------------------------------------------------------- */}
              <Step
                id="check"
                n={3}
                icon={CircleCheck}
                title="Check the connection"
                intro={
                  <>
                    Restart {chosen.label}, then ask it: <Code>List my Prompt Ops prompts</Code>. It
                    should answer with this workspace&apos;s prompts. An empty list still means it
                    connected — the workspace just has no prompts yet.
                  </>
                }
              />

              {/* 4 ------------------------------------------------------- */}
              <Step
                id="install"
                n={4}
                icon={Download}
                title="Install pops to record your agent's work"
                intro={
                  <>
                    <Code>pops</Code> is one small file from this site. It records what your agent
                    changes and the tokens it used. You need{" "}
                    <a href="https://nodejs.org" className={linkClass}>
                      Node.js 20+
                    </a>
                    .
                  </>
                }
              >
                <SubStep letter="a" title="Download it and add the pops command">
                  <Block
                    title={os.shell}
                    hint={
                      platform === "windows"
                        ? "Saves pops in your user folder and adds a pops command to PowerShell."
                        : "Saves pops in your home folder and adds a pops alias (use ~/.bashrc for bash)."
                    }
                    code={installCommands}
                    label="install pops commands"
                    prompt
                    wrap
                  />
                </SubStep>
                <SubStep letter="b" title="Sign in with your key">
                  <Block
                    title={os.shell}
                    hint="Saved once in your home folder, so every project uses it."
                    code={loginCommands}
                    label="login commands"
                    prompt
                    wrap
                  />
                  <p className="text-[0.9rem] leading-[1.6] text-zinc-500">
                    <Code>pops whoami</Code> should print <Code>app {site}</Code> and your workspace.
                  </p>
                </SubStep>
              </Step>

              {/* 5 ------------------------------------------------------- */}
              <Step
                id="run"
                n={5}
                icon={Bot}
                title="Run your agent"
                intro={
                  chosen.cli ? (
                    <>
                      One command, run in the project you want changed. It uses the {chosen.label}{" "}
                      account already signed in on your computer.
                    </>
                  ) : (
                    <>
                      {chosen.label} runs inside its editor, so <Code>pops</Code> can&apos;t start it.
                      Record the run around it instead.
                    </>
                  )
                }
              >
                <Segmented options={agentOptions} value={agent} onChange={setAgent} label="Your AI agent" />

                {chosen.cli ? (
                  <>
                    <Block
                      title={os.shell}
                      hint={`Add --model ${chosen.modelExample} to pick a model.`}
                      code={["cd path/to/your-project", `pops agent ${chosen.cli} "${ask}"`].join("\n")}
                      label={`pops agent ${chosen.cli} command`}
                      prompt
                      wrap
                    />

                    {/* What the one command does, so its output reads as five
                        familiar steps rather than a wall of text. */}
                    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                      {[
                        ["Baseline", "copies your files first (first run only)"],
                        ["Save prompt", "your request becomes a prompt version"],
                        ["Run agent", `${chosen.label} edits this folder`],
                        ["Record run", "the real diff → Agent runs"],
                        ["Report tokens", "real counts → Token analytics"],
                      ].map(([head, body], index) => (
                        <li key={head} className="rounded-lg border border-zinc-800 bg-zinc-900/30 px-3 py-2.5">
                          <p className="text-[0.85rem] font-medium text-zinc-200">
                            <span className="font-system-mono mr-1.5 text-emerald-400">{index + 1}</span>
                            {head}
                          </p>
                          <p className="mt-0.5 text-[0.8rem] leading-[1.45] text-zinc-500">{body}</p>
                        </li>
                      ))}
                    </ol>

                    <More summary={<>Rather watch {chosen.label} work? Record the run by hand</>}>
                      {manualLoop}
                    </More>
                  </>
                ) : (
                  manualLoop
                )}

                <Note>
                  The run appears under{" "}
                  <Link href="/dashboard/runs" className={linkClass}>
                    Agent runs
                  </Link>{" "}
                  with the full diff. Undo it with <Code>pops restore r12 --yes</Code> or the Restore
                  button. Add <Code>.pops/</Code> to your project&apos;s <Code>.gitignore</Code>.
                </Note>
              </Step>

              {/* 6 ------------------------------------------------------- */}
              <Step
                id="tokens"
                n={6}
                icon={ChartColumn}
                title="Token usage"
                last
                intro={
                  chosen.cli ? (
                    <>
                      Nothing to do — <Code>pops agent</Code> already sent the token counts{" "}
                      {chosen.label} reported. Open{" "}
                      <Link href="/dashboard/analytics" className={linkClass}>
                        Token analytics
                      </Link>{" "}
                      to see them by day, provider and model.
                    </>
                  ) : (
                    <>
                      {chosen.label} doesn&apos;t give its token counts to outside tools, so its runs
                      show in Agent runs but not in{" "}
                      <Link href="/dashboard/analytics" className={linkClass}>
                        Token analytics
                      </Link>
                      . Use Claude Code or Codex when you want tokens measured.
                    </>
                  )
                }
              >
                <More summary="Report tokens from your own app instead">
                  <p className="text-[0.9rem] leading-[1.6] text-zinc-400">
                    Every model API response includes its token usage. Send it after each call:
                  </p>
                  <Block
                    title={`${os.shell} — POST /api/usage`}
                    hint="Swap in the real numbers and model. requestId must be unique per call."
                    code={usageCommand}
                    label="usage report command"
                    wrap
                  />
                  <p className="text-[0.85rem] leading-[1.6] text-zinc-500">
                    Get a <Code>promptVersionId</Code> from{" "}
                    <Code>pops show &quot;prompt title&quot; --json</Code> (<Code>versions[0].id</Code>).
                    The model name picks the provider: <Code>claude-…</Code> Anthropic,{" "}
                    <Code>gpt-…</Code> OpenAI, <Code>gemini-…</Code> Google.
                  </p>
                </More>
              </Step>
            </ol>

            {/* ---- Troubleshooting --------------------------------------- */}
            <div id="help" className="mt-16 scroll-mt-24 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <LifeBuoy aria-hidden="true" className="h-[1.05rem] w-[1.05rem] text-zinc-500" />
                <h2 className="text-[1.1rem] font-[650] text-white">Troubleshooting</h2>
              </div>
              <dl className="mt-4 divide-y divide-zinc-800">
                {TROUBLE.map(([problem, fix]) => (
                  <div key={problem} className="grid gap-1 py-3 sm:grid-cols-[15rem_1fr] sm:gap-6">
                    <dt className="font-system-mono text-[0.85rem] text-zinc-200">{problem}</dt>
                    <dd className="text-[0.92rem] leading-[1.6] text-zinc-400">{fix}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 flex items-start gap-2 text-[0.88rem] leading-[1.6] text-zinc-500">
                <Wrench aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <Code>pops help</Code> lists every command; add <Code>--json</Code> to any of them to
                  see exactly what the server answered.
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
