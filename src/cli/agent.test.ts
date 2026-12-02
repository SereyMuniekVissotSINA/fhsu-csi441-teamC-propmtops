import assert from "node:assert/strict";
import test from "node:test";

import {
  agentArgs,
  codexDefaultModel,
  isAgentId,
  parseClaudeResult,
  parseCodexEvents,
  usdAmount,
} from "./agent";

// Shapes taken from real `claude -p --output-format json` and
// `codex exec --json` output, trimmed to the fields `pops agent` reads.

test("claude: per-model usage counts cache reads and writes as input", () => {
  const result = parseClaudeResult(
    JSON.stringify({
      type: "result",
      is_error: false,
      result: 'The footer now reads "See you soon!"',
      session_id: "abc-123",
      total_cost_usd: 0.0078,
      modelUsage: {
        "claude-haiku-5-5": {
          inputTokens: 10,
          cacheReadInputTokens: 200_000,
          cacheCreationInputTokens: 14_400,
          outputTokens: 850,
          costUSD: 0.0078,
        },
      },
    }),
  );
  assert.equal(result.reply, 'The footer now reads "See you soon!"');
  assert.equal(result.sessionId, "abc-123");
  assert.deepEqual(result.usage, [
    { model: "claude-haiku-5-5", inputTokens: 214_410, outputTokens: 850, costUsd: 0.0078 },
  ]);
});

test("claude: falls back to session usage when there is no per-model breakdown", () => {
  const result = parseClaudeResult(
    JSON.stringify({
      result: "ok",
      total_cost_usd: 0.01,
      usage: { input_tokens: 5, cache_read_input_tokens: 95, output_tokens: 40 },
    }),
    "sonnet",
  );
  assert.deepEqual(result.usage, [{ model: "sonnet", inputTokens: 100, outputTokens: 40, costUsd: 0.01 }]);
});

test("claude: an error result and non-JSON output both throw with a reason", () => {
  assert.throws(() => parseClaudeResult(JSON.stringify({ is_error: true, result: "Not logged in" })), /Not logged in/);
  assert.throws(() => parseClaudeResult("Please run /login"), /did not return JSON/);
});

test("codex: sums usage across turns and keeps the last agent message", () => {
  const stdout = [
    "Reading additional input from stdin...",
    JSON.stringify({ type: "thread.started", thread_id: "t-1" }),
    JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: "Working on it" } }),
    JSON.stringify({ type: "turn.completed", usage: { input_tokens: 60_000, cached_input_tokens: 50_000, output_tokens: 500 } }),
    JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: "Updated index.html" } }),
    JSON.stringify({ type: "turn.completed", usage: { input_tokens: 9_190, output_tokens: 325 } }),
  ].join("\n");
  const result = parseCodexEvents(stdout, "gpt-5.6-luna");
  assert.equal(result.reply, "Updated index.html");
  assert.equal(result.sessionId, "t-1");
  assert.deepEqual(result.usage, [{ model: "gpt-5.6-luna", inputTokens: 69_190, outputTokens: 825, costUsd: 0 }]);
});

test("codex: a failed turn surfaces the provider's message", () => {
  const stdout = JSON.stringify({
    type: "turn.failed",
    error: {
      message: JSON.stringify({
        error: { message: "The 'gpt-6.1-sol' model is not supported when using Codex with a ChatGPT account." },
      }),
    },
  });
  assert.throws(() => parseCodexEvents(stdout, "gpt-6.1-sol"), /not supported[^]*--model/);
});

test("agentArgs keeps the task as one argument and adds the model only when given", () => {
  assert.deepEqual(agentArgs("claude", 'Add a "Sides" section'), [
    "-p", 'Add a "Sides" section', "--output-format", "json", "--permission-mode", "acceptEdits",
  ]);
  assert.deepEqual(agentArgs("codex", "Fix it", "gpt-5.6-sol").slice(-3), ["-m", "gpt-5.6-sol", "Fix it"]);
});

test("helpers: agent ids, Codex default model, and USD formatting", () => {
  assert.equal(isAgentId("claude"), true);
  assert.equal(isAgentId("copilot"), false);
  assert.equal(codexDefaultModel('model = "gpt-5.6-sol"\nmodel_reasoning_effort = "high"'), "gpt-5.6-sol");
  assert.equal(codexDefaultModel(null), "codex");
  assert.equal(usdAmount(0.0078), "0.0078");
  assert.equal(usdAmount(0.000000012), "0.00000001");
  assert.equal(usdAmount(0), "0");
  assert.equal(usdAmount(12.5), "12.5");
});
