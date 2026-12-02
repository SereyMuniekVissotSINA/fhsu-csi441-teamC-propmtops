import type { WorkspaceRole } from "@/generated/prisma/enums";
import { KEY_PREFIX, hashKey, verifyApiKey } from "@/lib/api-keys";
import { AuthzError, atLeast, requireMember, requireSession } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { effectiveKeyRole } from "@/lib/roles";

// Who is calling an API route.
//
// Until now every route trusted a browser session only, which left workspace
// API keys unusable for anything but being listed — and made a command-line
// client impossible. A caller is now either a signed-in user or a workspace
// key, and routes ask for what they need through the `requireCaller*` helpers
// instead of reaching for the session directly.
//
// A key is deliberately weaker than its creator: it is scoped to one workspace
// and acts as an EDITOR there. It can read and write prompts and generate code;
// it can never manage members or mint more keys. Those routes still call
// `requireMember`, which needs a session, so a key presenting itself there gets
// 401 and no path to privilege escalation.
//
// Writes are attributed to the key's creator, which is why minting is
// per-person rather than owner-only: a key shared between members makes all of
// their history read as one person's. `canMintKey` in src/lib/roles.ts holds
// that rule.

export type Caller =
  | { kind: "session"; userId: string }
  // `userId` is the key's creator, used to attribute writes. Null for keys
  // minted before that was recorded.
  | {
      kind: "key";
      keyId: string;
      workspaceId: string;
      userId: string | null;
      /** What the key may do right now — see `effectiveKeyRole`. */
      role: WorkspaceRole;
    };

// `KEY_ROLE` — read and write, never administration — is defined in
// `src/lib/roles.ts` alongside `canMintKey`, which gates issuing a key on
// already holding that same authority.

/**
 * True when the request carries a bearer key rather than a cookie.
 *
 * Routes check this before their origin guard: cross-site request forgery is a
 * browser problem, because browsers attach cookies automatically. Nothing
 * attaches an `Authorization` header on a user's behalf, so a key-authenticated
 * request has nothing to forge and no Origin header to offer.
 */
export function usesBearerKey(request: Request): boolean {
  return bearerToken(request) !== null;
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const [scheme, ...rest] = header.trim().split(/\s+/);
  if (scheme.toLowerCase() !== "bearer") return null;
  const token = rest.join("");
  return token.startsWith(KEY_PREFIX) ? token : null;
}

/** Identify the caller, by key when one is presented and by session otherwise. */
export async function requireCaller(request: Request): Promise<Caller> {
  const token = bearerToken(request);
  if (!token) {
    const session = await requireSession();
    return { kind: "session", userId: session.user.id };
  }

  // Looked up by hash rather than scanned: the column is unique and indexed, so
  // this is one probe. `verifyApiKey` then confirms in constant time.
  const record = await prisma.apiKey.findUnique({
    where: { hashedKey: hashKey(token) },
    select: {
      id: true,
      hashedKey: true,
      workspaceId: true,
      createdById: true,
      revokedAt: true,
      lastUsedAt: true,
    },
  });

  if (!record || !verifyApiKey(token, record.hashedKey)) {
    throw new AuthzError(401, "API key is not valid.");
  }
  if (record.revokedAt) throw new AuthzError(401, "API key has been revoked.");

  // The creator's role *today*, not when the key was minted: removing someone
  // from the workspace ends their CLI and agent access at once, and demoting
  // them to VIEWER leaves their key read-only (`effectiveKeyRole`).
  const membership = record.createdById
    ? await prisma.membership.findUnique({
        where: {
          userId_workspaceId: { userId: record.createdById, workspaceId: record.workspaceId },
        },
        select: { role: true },
      })
    : undefined;
  const role = effectiveKeyRole(membership === undefined ? undefined : (membership?.role ?? null));
  if (!role) {
    throw new AuthzError(
      401,
      "This API key belongs to someone who is no longer a member of its workspace. Generate a new key.",
    );
  }

  await touchKey(record.id, record.lastUsedAt);

  return {
    kind: "key",
    keyId: record.id,
    workspaceId: record.workspaceId,
    userId: record.createdById,
    role,
  };
}

/**
 * Record that a key was used, but not on every single request: a `pops log`
 * that reads three endpoints should not cost three writes. A minute of
 * resolution is plenty for "when was this key last used?".
 */
async function touchKey(id: string, lastUsedAt: Date | null): Promise<void> {
  if (lastUsedAt && Date.now() - lastUsedAt.getTime() < 60_000) return;
  await prisma.apiKey.update({ where: { id }, data: { lastUsedAt: new Date() } });
}

/** Assert the caller may act on `workspaceId` with at least `minimum`. */
export async function requireCallerWorkspace(
  request: Request,
  workspaceId: string,
  minimum: WorkspaceRole = "VIEWER",
): Promise<{ caller: Caller; role: WorkspaceRole }> {
  const caller = await requireCaller(request);

  if (caller.kind === "key") {
    // A key that names another workspace is told the workspace is missing, the
    // same answer a non-member gets, so a key cannot probe for other ids.
    if (caller.workspaceId !== workspaceId) {
      throw new AuthzError(404, "Workspace not found.");
    }
    if (!atLeast(caller.role, minimum)) {
      throw new AuthzError(403, `An API key cannot perform this action; it acts as ${caller.role}.`);
    }
    return { caller, role: caller.role };
  }

  const { role } = await requireMember(workspaceId, minimum);
  return { caller, role };
}

/**
 * Assert the caller may act on `promptId`, and hand back its workspace.
 *
 * Authentication happens before the lookup, for the same reason it does in
 * `requirePromptMember`: resolving the prompt first would answer "does this id
 * exist?" for an anonymous caller, since a missing prompt answers 404 where a
 * real one answers 401.
 */
export async function requireCallerPrompt(
  request: Request,
  promptId: string,
  minimum: WorkspaceRole = "VIEWER",
): Promise<{ caller: Caller; role: WorkspaceRole; workspaceId: string }> {
  const caller = await requireCaller(request);

  const prompt = await prisma.prompt.findUnique({
    where: { id: promptId },
    select: { workspaceId: true },
  });
  if (!prompt) throw new AuthzError(404, "Prompt not found.");

  if (caller.kind === "key") {
    if (caller.workspaceId !== prompt.workspaceId) {
      throw new AuthzError(404, "Prompt not found.");
    }
    if (!atLeast(caller.role, minimum)) {
      throw new AuthzError(403, `An API key cannot perform this action; it acts as ${caller.role}.`);
    }
    return { caller, role: caller.role, workspaceId: prompt.workspaceId };
  }

  const { role } = await requireMember(prompt.workspaceId, minimum);
  return { caller, role, workspaceId: prompt.workspaceId };
}

/**
 * Assert the caller may act on `runId`, and hand back its workspace.
 *
 * Same order as above, and for the same reason: a lookup before the caller is
 * identified would answer "does this run exist?" for anyone, since a missing
 * row returns 404 where a real one returns 401. A non-member — and a key from
 * another workspace — gets 404 rather than 403, so neither can confirm that a
 * run id belongs to somebody.
 */
export async function requireCallerRun(
  request: Request,
  runId: string,
  minimum: WorkspaceRole = "VIEWER",
): Promise<{ caller: Caller; role: WorkspaceRole; workspaceId: string }> {
  const caller = await requireCaller(request);

  const run = await prisma.agentRun.findUnique({
    where: { id: runId },
    select: { workspaceId: true },
  });
  if (!run) throw new AuthzError(404, "Run not found.");

  if (caller.kind === "key") {
    if (caller.workspaceId !== run.workspaceId) {
      throw new AuthzError(404, "Run not found.");
    }
    if (!atLeast(caller.role, minimum)) {
      throw new AuthzError(403, `An API key cannot perform this action; it acts as ${caller.role}.`);
    }
    return { caller, role: caller.role, workspaceId: run.workspaceId };
  }

  const { role } = await requireMember(run.workspaceId, minimum);
  return { caller, role, workspaceId: run.workspaceId };
}

/**
 * Assert the caller may act on `snapshotId`, and hand back its workspace.
 *
 * Same order and the same 404-not-403 answer as the run and prompt helpers: a
 * snapshot id nobody can reach is indistinguishable from one that is gone.
 */
export async function requireCallerSnapshot(
  request: Request,
  snapshotId: string,
  minimum: WorkspaceRole = "VIEWER",
): Promise<{ caller: Caller; role: WorkspaceRole; workspaceId: string }> {
  const caller = await requireCaller(request);

  const snapshot = await prisma.snapshot.findUnique({
    where: { id: snapshotId },
    select: { workspaceId: true },
  });
  if (!snapshot) throw new AuthzError(404, "Snapshot not found.");

  if (caller.kind === "key") {
    if (caller.workspaceId !== snapshot.workspaceId) {
      throw new AuthzError(404, "Snapshot not found.");
    }
    if (!atLeast(caller.role, minimum)) {
      throw new AuthzError(403, `An API key cannot perform this action; it acts as ${caller.role}.`);
    }
    return { caller, role: caller.role, workspaceId: snapshot.workspaceId };
  }

  const { role } = await requireMember(snapshot.workspaceId, minimum);
  return { caller, role, workspaceId: snapshot.workspaceId };
}

/** Author for records that keep one optionally — versions, code commits. */
export function authorIdFor(caller: Caller): string | null {
  return caller.userId;
}

/**
 * Author for records that require one, such as a new prompt. A key with no
 * creator on record cannot satisfy that, and says so plainly rather than
 * attributing the work to someone arbitrary.
 */
export function requireAuthorId(caller: Caller): string {
  if (caller.userId) return caller.userId;
  throw new AuthzError(
    403,
    "This API key has no creator on record, so it cannot create a prompt. Create a new key and use that.",
  );
}
