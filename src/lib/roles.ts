import type { WorkspaceRole } from "@/generated/prisma/enums";

// Pure role logic, deliberately free of imports that touch auth, Prisma, or the
// environment. `src/lib/authz.ts` pulls in `@/auth`, which validates env at
// module load — keeping these here means they stay unit-testable on their own.

const rank: Record<WorkspaceRole, number> = { VIEWER: 0, EDITOR: 1, OWNER: 2 };

export function atLeast(role: WorkspaceRole, minimum: WorkspaceRole): boolean {
  return rank[role] >= rank[minimum];
}

export function canEdit(role: WorkspaceRole): boolean {
  return atLeast(role, "EDITOR");
}

/**
 * The authority a workspace API key carries once issued.
 *
 * A key is deliberately weaker than an owner: it reads and writes prompts and
 * never administers the workspace. `src/lib/api-auth.ts` applies this to every
 * key-authenticated request, and imports it from here so there is one
 * definition rather than two that can drift apart.
 */
export const KEY_ROLE: WorkspaceRole = "EDITOR";

/**
 * Whether `role` may mint a key for themselves.
 *
 * The bar is exactly the authority the key will carry, and that equality is
 * the whole security property: a VIEWER issuing an EDITOR-powered key would
 * hand themselves write access they do not have, which is privilege escalation
 * by a different route. Expressing it as `atLeast(role, KEY_ROLE)` means
 * changing what a key can do also changes who may issue one, in one edit.
 *
 * Minting is per-person on purpose — a key records its creator and writes are
 * attributed to them, so a shared key makes every member's history read as one
 * person's. Requiring OWNER to mint forced exactly that sharing.
 */
export function canMintKey(role: WorkspaceRole): boolean {
  return atLeast(role, KEY_ROLE);
}

/**
 * Whether `role` may see and revoke *other people's* keys.
 *
 * Owners administer the whole workspace, so they get the full list — somebody
 * has to be able to revoke the key of a member who has left. Everyone else is
 * confined to their own, which is all they need and all they should see.
 */
export function canManageAllKeys(role: WorkspaceRole): boolean {
  return atLeast(role, "OWNER");
}

/**
 * The extra `where` clause that confines a key query to the caller's own keys.
 *
 * Returned as a filter fragment, and spread into the query rather than applied
 * afterwards, for two reasons: a key belonging to someone else is never loaded,
 * and a write that targets one matches no row — so revoking a colleague's key
 * answers "not found" instead of confirming it exists.
 *
 * It lives here, as one function, because the same rule is needed by the keys
 * route, the revoke action and the Team page. Four copies of a ternary that
 * decides who can see a credential is three chances for one of them to drift.
 */
export function ownKeysOnly(
  role: WorkspaceRole,
  userId: string,
): { createdById?: string } {
  return canManageAllKeys(role) ? {} : { createdById: userId };
}

/**
 * What a key may do *right now*, from its creator's current membership.
 *
 * Minting checks the creator's role once; this checks it on every request,
 * because membership changes after a key is issued. Without it, a teammate
 * removed from the workspace — or demoted to VIEWER — would keep full KEY_ROLE
 * access through their CLI and agent until an owner remembered to revoke it.
 *
 *   - creator's role is EDITOR or above → KEY_ROLE (never administration)
 *   - creator was demoted to VIEWER      → VIEWER (read-only)
 *   - creator is no longer a member      → null (the key is dead)
 *   - `undefined`: the key predates creators being recorded, so it keeps
 *     KEY_ROLE rather than breaking.
 */
export function effectiveKeyRole(
  creatorRole: WorkspaceRole | null | undefined,
): WorkspaceRole | null {
  if (creatorRole === undefined) return KEY_ROLE;
  if (creatorRole === null) return null;
  return atLeast(creatorRole, KEY_ROLE) ? KEY_ROLE : creatorRole;
}

/**
 * Guard for removing or demoting a member. A workspace must always keep at
 * least one OWNER, otherwise it becomes permanently unmanageable.
 *
 * `nextRole` is null when the member is being removed outright.
 */
export function wouldOrphanWorkspace(
  members: Array<{ userId: string; role: WorkspaceRole }>,
  targetUserId: string,
  nextRole: WorkspaceRole | null,
): boolean {
  const remaining = members
    .filter((m) => m.userId !== targetUserId)
    .concat(nextRole ? [{ userId: targetUserId, role: nextRole }] : []);

  return !remaining.some((m) => m.role === "OWNER");
}
