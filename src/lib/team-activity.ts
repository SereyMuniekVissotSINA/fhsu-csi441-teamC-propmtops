// The team activity feed: what each member of a workspace has been doing.
//
// Built from records the app already keeps — prompt versions, generated-code
// commits, agent runs, memberships, API keys — so nothing new is written to
// produce it. Import-free so the merging rules are unit-tested.

export type ActivityKind =
  | "prompt-created"
  | "version-saved"
  | "code-generated"
  | "agent-run"
  | "restore-requested"
  | "restore-applied"
  | "member-joined"
  | "key-created"
  | "key-revoked";

export type ActivityEvent = {
  id: string;
  at: Date;
  kind: ActivityKind;
  /** Who did it; null when the record no longer names anyone. */
  actorId: string | null;
  /** Plain sentence after the actor's name, e.g. "saved a version of Support". */
  summary: string;
  /** Optional extra line: a change note, a model, a token count. */
  detail?: string;
  href?: string;
};

/**
 * A prompt's first version is shown as "created the prompt", not as a separate
 * save. `firstVersionIds` holds the earliest version of each prompt, so this is
 * exact — no guessing from how close two timestamps are.
 */
export function isInitialVersion(versionId: string, firstVersionIds: ReadonlySet<string>): boolean {
  return firstVersionIds.has(versionId);
}

/** Newest first, optionally only one member's, capped at `limit`. */
export function mergeActivity(
  groups: ActivityEvent[][],
  { actorId, limit }: { actorId?: string | null; limit: number },
): ActivityEvent[] {
  return groups
    .flat()
    .filter((event) => !actorId || event.actorId === actorId)
    .sort((a, b) => b.at.getTime() - a.at.getTime() || a.id.localeCompare(b.id))
    .slice(0, Math.max(limit, 0));
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function relativeTime(at: Date, now: Date): string {
  const seconds = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return at.toISOString().slice(0, 10);
}

// Registration creates the personal workspace with slug `workspace-<uuid>`
// (see `/api/register`); every workspace created from the dashboard form is a
// team workspace, even before anyone else joins it.
const PERSONAL_SLUG = /^workspace-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** "Personal", or "Team · N" with its member count. */
export function workspaceKind(slug: string, memberCount: number): string {
  return PERSONAL_SLUG.test(slug) ? "Personal" : `Team · ${memberCount}`;
}
