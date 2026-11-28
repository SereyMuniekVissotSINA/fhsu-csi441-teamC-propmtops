// Token aggregation for the Token analytics page.
//
// Import-free apart from the provider rules, like `analytics.ts`: plain rows
// in, plain numbers out, so the maths is unit-tested without Prisma.
//
// A row is one model call that reported (or failed to report) token usage:
//   - "generation": a code-generation commit made from a prompt (CodeCommit)
//   - "app": a measurement an external app submitted with a workspace API key
//     (UsageRecord)
// Token counts are nullable because a provider may not report them; such rows
// still count as requests, and the totals say how many were unmeasured.

import { providerOf } from "./ai-providers";

export type TokenSource = "generation" | "app";

export type TokenEvent = {
  at: Date;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Who the usage is attributed to; null when no person can be named. */
  userId: string | null;
  source: TokenSource;
};

export type Totals = {
  requests: number;
  input: number;
  output: number;
  total: number;
  /** Requests that reported no token counts at all. */
  unmeasured: number;
};

function add(totals: Totals, event: TokenEvent) {
  totals.requests += 1;
  if (event.inputTokens === null && event.outputTokens === null) {
    totals.unmeasured += 1;
    return;
  }
  totals.input += event.inputTokens ?? 0;
  totals.output += event.outputTokens ?? 0;
  totals.total = totals.input + totals.output;
}

const empty = (): Totals => ({ requests: 0, input: 0, output: 0, total: 0, unmeasured: 0 });

export function totalsOf(events: TokenEvent[]): Totals {
  const totals = empty();
  for (const event of events) add(totals, event);
  return totals;
}

export type DayTokens = Totals & { /** `YYYY-MM-DD`, UTC */ date: string };

/**
 * Tokens per UTC day over a trailing window, oldest first, with empty days
 * included so a gap reads as a gap. `now` is a parameter for testability.
 */
export function tokensByDay(events: TokenEvent[], days: number, now: Date): DayTokens[] {
  const span = Math.max(Math.floor(days), 1);
  const DAY_MS = 86_400_000;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const buckets = new Map<string, DayTokens>();
  for (let offset = span - 1; offset >= 0; offset -= 1) {
    const date = new Date(today - offset * DAY_MS).toISOString().slice(0, 10);
    buckets.set(date, { date, ...empty() });
  }
  for (const event of events) {
    const bucket = buckets.get(event.at.toISOString().slice(0, 10));
    if (bucket) add(bucket, event);
  }
  return [...buckets.values()];
}

export type ProviderTokens = Totals & { provider: string; label: string; models: number };

/** Usage per AI provider (brand), most tokens first. */
export function tokensByProvider(events: TokenEvent[]): ProviderTokens[] {
  const groups = new Map<string, ProviderTokens & { modelSet: Set<string> }>();
  for (const event of events) {
    const { id, label } = providerOf(event.model);
    const group = groups.get(id) ?? { provider: id, label, models: 0, modelSet: new Set<string>(), ...empty() };
    add(group, event);
    group.modelSet.add(event.model || "unknown");
    groups.set(id, group);
  }
  return [...groups.values()]
    .map(({ modelSet, ...group }) => ({ ...group, models: modelSet.size }))
    .sort((a, b) => b.total - a.total || b.requests - a.requests || a.label.localeCompare(b.label));
}

export type ModelTokens = Totals & { model: string; provider: string };

/** Usage per model, most tokens first; the provider label rides along. */
export function tokensByModel(events: TokenEvent[]): ModelTokens[] {
  const groups = new Map<string, ModelTokens>();
  for (const event of events) {
    const model = event.model || "unknown";
    const group = groups.get(model) ?? { model, provider: providerOf(model).label, ...empty() };
    add(group, event);
    groups.set(model, group);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || b.requests - a.requests || a.model.localeCompare(b.model));
}

export type MemberTokens = Totals & { userId: string | null };

/** Usage per person (null = not attributable), most tokens first. */
export function tokensByMember(events: TokenEvent[]): MemberTokens[] {
  const groups = new Map<string | null, MemberTokens>();
  for (const event of events) {
    const group = groups.get(event.userId) ?? { userId: event.userId, ...empty() };
    add(group, event);
    groups.set(event.userId, group);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || b.requests - a.requests);
}

export function tokensBySource(events: TokenEvent[]): Record<TokenSource, Totals> {
  const result: Record<TokenSource, Totals> = { generation: empty(), app: empty() };
  for (const event of events) add(result[event.source], event);
  return result;
}

/** Compact token count: 950, 12.4K, 3.2M. */
export function formatTokens(value: number): string {
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}K`;
  return `${(value / 1_000_000).toFixed(value < 10_000_000 ? 1 : 0)}M`;
}
