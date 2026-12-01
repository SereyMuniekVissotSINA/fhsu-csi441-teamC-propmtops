import assert from "node:assert/strict";
import test from "node:test";

import { providerOf } from "./ai-providers";
import { isInitialVersion, mergeActivity, relativeTime, workspaceKind, type ActivityEvent } from "./team-activity";
import {
  formatTokens,
  tokensByDay,
  tokensByMember,
  tokensByModel,
  tokensByProvider,
  tokensBySource,
  totalsOf,
  type TokenEvent,
} from "./token-analytics";

test("model IDs map to their AI provider", () => {
  const cases: [string, string][] = [
    ["gpt-4o-mini", "OpenAI"],
    ["cx/gpt-5.5", "OpenAI"],
    ["openai/gpt-oss-120b", "OpenAI"],
    ["o3-mini", "OpenAI"],
    ["claude-sonnet-4-5", "Anthropic"],
    ["anthropic/claude-3.5-haiku", "Anthropic"],
    ["gemini-2.5-flash", "Google"],
    ["google/gemma-3-27b", "Google"],
    ["meta-llama/llama-3.3-70b-instruct", "Meta"],
    ["mistral-large-latest", "Mistral"],
    ["deepseek-chat", "DeepSeek"],
    ["qwen2.5-coder", "Alibaba (Qwen)"],
    ["grok-3", "xAI"],
  ];
  for (const [model, label] of cases) assert.equal(providerOf(model).label, label, model);
  assert.equal(providerOf("").id, "other");
  assert.equal(providerOf("my-custom-model").id, "other");
});

const at = (iso: string) => new Date(iso);
const events: TokenEvent[] = [
  { at: at("2026-11-26T10:00:00Z"), model: "gpt-4o", inputTokens: 100, outputTokens: 50, userId: "u1", source: "generation" },
  { at: at("2026-11-26T12:00:00Z"), model: "gpt-4o", inputTokens: 200, outputTokens: 100, userId: "u2", source: "app" },
  { at: at("2026-11-27T09:00:00Z"), model: "claude-sonnet-4", inputTokens: 300, outputTokens: 30, userId: "u1", source: "app" },
  { at: at("2026-11-28T08:00:00Z"), model: "gemini-2.5-pro", inputTokens: null, outputTokens: null, userId: null, source: "generation" },
];

test("totals count unmeasured requests separately", () => {
  assert.deepEqual(totalsOf(events), { requests: 4, input: 600, output: 180, total: 780, unmeasured: 1 });
});

test("tokens are bucketed by UTC day with empty days kept", () => {
  const days = tokensByDay(events, 4, at("2026-11-28T15:00:00Z"));
  assert.deepEqual(days.map((d) => [d.date, d.total, d.requests]), [
    ["2026-11-25", 0, 0],
    ["2026-11-26", 450, 2],
    ["2026-11-27", 330, 1],
    ["2026-11-28", 0, 1],
  ]);
});

test("usage groups by provider, model, member, and source", () => {
  const providers = tokensByProvider(events);
  assert.deepEqual(providers.map((p) => [p.label, p.total, p.requests, p.models]), [
    ["OpenAI", 450, 2, 1],
    ["Anthropic", 330, 1, 1],
    ["Google", 0, 1, 1],
  ]);
  const models = tokensByModel(events);
  assert.deepEqual(models[0], { model: "gpt-4o", provider: "OpenAI", requests: 2, input: 300, output: 150, total: 450, unmeasured: 0 });
  const members = tokensByMember(events);
  assert.deepEqual(members.map((m) => [m.userId, m.total]), [["u1", 480], ["u2", 300], [null, 0]]);
  const sources = tokensBySource(events);
  assert.equal(sources.generation.total, 150);
  assert.equal(sources.app.total, 630);
});

test("token counts format compactly", () => {
  assert.equal(formatTokens(950), "950");
  assert.equal(formatTokens(1234), "1.2K");
  assert.equal(formatTokens(45_600), "46K");
  assert.equal(formatTokens(3_200_000), "3.2M");
});

test("activity merges newest first, filters by member, and caps", () => {
  const event = (id: string, iso: string, actorId: string): ActivityEvent =>
    ({ id, at: at(iso), kind: "version-saved", actorId, summary: id });
  const merged = mergeActivity(
    [[event("a", "2026-11-26T10:00:00Z", "u1")], [event("b", "2026-11-27T10:00:00Z", "u2"), event("c", "2026-11-28T10:00:00Z", "u1")]],
    { limit: 2 },
  );
  assert.deepEqual(merged.map((e) => e.id), ["c", "b"]);
  const mine = mergeActivity([[event("a", "2026-11-26T10:00:00Z", "u1"), event("b", "2026-11-27T10:00:00Z", "u2")]], { actorId: "u1", limit: 10 });
  assert.deepEqual(mine.map((e) => e.id), ["a"]);
});

test("a prompt's first version is recognised as its creation, however soon it is edited", () => {
  const first = new Set(["v1"]);
  assert.equal(isInitialVersion("v1", first), true);
  assert.equal(isInitialVersion("v2", first), false);
});

test("relative times and workspace labels read naturally", () => {
  const now = at("2026-11-28T12:00:00Z");
  assert.equal(relativeTime(at("2026-11-28T11:59:30Z"), now), "just now");
  assert.equal(relativeTime(at("2026-11-28T11:30:00Z"), now), "30 min ago");
  assert.equal(relativeTime(at("2026-11-28T09:00:00Z"), now), "3 h ago");
  assert.equal(relativeTime(at("2026-11-26T12:00:00Z"), now), "2 days ago");
  assert.equal(relativeTime(at("2026-11-01T12:00:00Z"), now), "2026-11-01");
  // The label follows the workspace's own flag, not its slug: a personal
  // workspace keeps reading "Personal" however it happens to be named.
  assert.equal(workspaceKind(true, 1), "Personal");
  assert.equal(workspaceKind(true, 4), "Personal");
  assert.equal(workspaceKind(false, 1), "Team · 1");
  assert.equal(workspaceKind(false, 4), "Team · 4");
});
