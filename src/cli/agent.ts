import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

// `pops agent`: run a coding agent on this project and keep its receipts.
//
// The agent runs headless with its own login — Claude Code or Codex, whatever
// account is signed in on this machine — so Prompt Ops never holds a model key
// for it. What comes back is the agent's own report of the session, and the two
// things Prompt Ops wants from it are the reply (kept with the run) and the
// token usage (sent to Token analytics). Both are read from the agent's
// machine-readable output rather than scraped from its prose.
//
// Parsing is kept free of I/O so it can be tested against captured output;
// launching is the one impure function here.

export const AGENTS = {
  claude: { label: "Claude Code", pushName: "claude-code", binary: "claude" },
  codex: { label: "Codex", pushName: "codex", binary: "codex" },
} as const;

export type AgentId = keyof typeof AGENTS;

export function isAgentId(value: string | undefined): value is AgentId {
  return value === "claude" || value === "codex";
}

/** One model's share of a session. Input includes cache reads and writes. */
export type ModelUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** In USD, as the agent priced it; 0 when the agent does not say. */
  costUsd: number;
};

export type AgentResult = {
  reply: string;
  sessionId: string | null;
  usage: ModelUsage[];
};

/** The argv each agent needs to work unattended, inside `root` only. */
export function agentArgs(agent: AgentId, task: string, model?: string): string[] {
  if (agent === "claude") {
    // acceptEdits: file edits go through without a prompt nobody is there to
    // answer; anything beyond editing files still needs permission and is
    // refused, which is the safe failure for an unattended run.
    return ["-p", task, "--output-format", "json", "--permission-mode", "acceptEdits",
      ...(model ? ["--model", model] : [])];
  }
  // workspace-write: Codex may only write inside the folder it runs in.
  return ["exec", "--json", "-s", "workspace-write", "--skip-git-repo-check",
    ...(model ? ["-m", model] : []), task];
}

const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/**
 * Claude Code's `--output-format json` result: one object with the reply in
 * `result` and per-model usage in `modelUsage`. Older builds only had the
 * session-wide `usage`, which is used when the per-model breakdown is absent.
 */
export function parseClaudeResult(stdout: string, fallbackModel = "claude"): AgentResult {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(stdout.trim());
  } catch {
    throw new Error("Claude Code did not return JSON. Run `claude` once to sign in, then try again.");
  }
  if (data.is_error) {
    throw new Error(`Claude Code failed: ${String(data.result ?? data.subtype ?? "unknown error")}`);
  }

  const usage: ModelUsage[] = [];
  const perModel = data.modelUsage as Record<string, Record<string, unknown>> | undefined;
  if (perModel && typeof perModel === "object") {
    for (const [model, u] of Object.entries(perModel)) {
      usage.push({
        model,
        inputTokens: num(u.inputTokens) + num(u.cacheReadInputTokens) + num(u.cacheCreationInputTokens),
        outputTokens: num(u.outputTokens),
        costUsd: num(u.costUSD),
      });
    }
  } else if (data.usage && typeof data.usage === "object") {
    const u = data.usage as Record<string, unknown>;
    usage.push({
      model: fallbackModel,
      inputTokens:
        num(u.input_tokens) + num(u.cache_read_input_tokens) + num(u.cache_creation_input_tokens),
      outputTokens: num(u.output_tokens),
      costUsd: num(data.total_cost_usd),
    });
  }

  return {
    reply: typeof data.result === "string" ? data.result : "",
    sessionId: typeof data.session_id === "string" ? data.session_id : null,
    usage,
  };
}

/**
 * Codex's `exec --json` stream: one JSON event per line. Usage arrives on each
 * `turn.completed`, the reply as `agent_message` items, and a failed turn says
 * why — usually a model the account cannot use.
 */
export function parseCodexEvents(stdout: string, model: string): AgentResult {
  let reply = "";
  let sessionId: string | null = null;
  let inputTokens = 0;
  let outputTokens = 0;

  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim().startsWith("{")) continue;
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof event.thread_id === "string") sessionId = event.thread_id;
    const item = event.item as Record<string, unknown> | undefined;
    if (item?.type === "agent_message" && typeof item.text === "string") reply = item.text;
    if (event.type === "turn.completed" && event.usage && typeof event.usage === "object") {
      const u = event.usage as Record<string, unknown>;
      inputTokens += num(u.input_tokens);
      outputTokens += num(u.output_tokens);
    }
    if (event.type === "turn.failed") {
      const raw = (event.error as Record<string, unknown> | undefined)?.message;
      let message = typeof raw === "string" ? raw : "unknown error";
      try {
        message = (JSON.parse(message) as { error?: { message?: string } }).error?.message ?? message;
      } catch {
        // Already plain text.
      }
      throw new Error(`Codex failed: ${message}  (pick a model your plan has with --model)`);
    }
  }

  return { reply, sessionId, usage: [{ model, inputTokens, outputTokens, costUsd: 0 }] };
}

/**
 * A USD amount as the usage API wants it: plain decimal, at most 8 places, no
 * exponent — `0.0078`, not `7.8e-3`.
 */
export function usdAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return value.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
}

/** The model Codex will use when none is passed: the one in its config file. */
export function codexDefaultModel(configText: string | null): string {
  const match = configText?.match(/^\s*model\s*=\s*"([^"]+)"/m);
  return match?.[1] ?? "codex";
}

export function readCodexConfig(): string | null {
  const path = join(homedir(), ".codex", "config.toml");
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/** Find an executable on PATH, trying the Windows extensions in order. */
function which(binary: string): string | null {
  const exts = process.platform === "win32" ? ["", ".exe", ".cmd", ".bat"] : [""];
  for (const dir of (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":")) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = join(dir, binary + ext);
      if (existsSync(candidate) && (ext !== "" || process.platform !== "win32")) return candidate;
    }
  }
  return null;
}

/**
 * How to launch the agent without a shell.
 *
 * No shell means the task text reaches the agent exactly as typed — quotes and
 * all — on every platform. On Windows an npm-installed CLI is a `.cmd` shim,
 * which cannot be spawned without one, so the shim's own target is run with
 * node instead.
 */
export function resolveLauncher(agent: AgentId): { command: string; prefix: string[] } {
  const binary = AGENTS[agent].binary;
  const found = which(binary);
  if (!found) {
    throw new Error(
      `${AGENTS[agent].label} is not installed or not on PATH. Install it, sign in once, then try again.`,
    );
  }
  if (/\.(cmd|bat)$/i.test(found)) {
    const script = join(dirname(found), "node_modules", "@openai", "codex", "bin", "codex.js");
    if (agent === "codex" && existsSync(script)) return { command: "node", prefix: [script] };
    throw new Error(`${AGENTS[agent].label} is installed as ${found}, which pops cannot launch directly.`);
  }
  return { command: found, prefix: [] };
}

/** Run the agent in `root`, with no stdin, and collect what it prints. */
export function launchAgent(
  agent: AgentId,
  args: string[],
  root: string,
): Promise<{ stdout: string; stderr: string; code: number; ms: number }> {
  const { command, prefix } = resolveLauncher(agent);
  const started = Date.now();
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, [...prefix, ...args], {
      cwd: root,
      // Closed stdin: `codex exec` otherwise waits for more input when it is
      // not attached to a terminal.
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    // Decoded as a stream, so a multi-byte character split across chunks
    // arrives whole.
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) =>
      resolvePromise({ stdout, stderr, code: code ?? 1, ms: Date.now() - started }),
    );
  });
}
