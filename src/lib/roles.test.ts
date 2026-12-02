import assert from "node:assert/strict";
import test from "node:test";

import {
  atLeast,
  canEdit,
  canManageAllKeys,
  canMintKey,
  effectiveKeyRole,
  KEY_ROLE,
  ownKeysOnly,
  wouldOrphanWorkspace,
} from "./roles";

test("role ranking is ordered, not just equality", () => {
  assert.equal(atLeast("OWNER", "VIEWER"), true);
  assert.equal(atLeast("EDITOR", "VIEWER"), true);
  assert.equal(atLeast("EDITOR", "EDITOR"), true);
  assert.equal(atLeast("VIEWER", "EDITOR"), false);
  assert.equal(atLeast("EDITOR", "OWNER"), false);
});

test("viewers cannot edit, editors and owners can", () => {
  assert.equal(canEdit("VIEWER"), false);
  assert.equal(canEdit("EDITOR"), true);
  assert.equal(canEdit("OWNER"), true);
});

test("the last owner cannot be demoted or removed", () => {
  const members = [
    { userId: "alex", role: "OWNER" as const },
    { userId: "sam", role: "EDITOR" as const },
  ];

  // Demoting the only owner would leave nobody able to manage the workspace.
  assert.equal(wouldOrphanWorkspace(members, "alex", "EDITOR"), true);
  assert.equal(wouldOrphanWorkspace(members, "alex", null), true);
});

test("removing a non-owner, or one of several owners, is allowed", () => {
  const members = [
    { userId: "alex", role: "OWNER" as const },
    { userId: "sam", role: "EDITOR" as const },
  ];
  assert.equal(wouldOrphanWorkspace(members, "sam", null), false);

  const twoOwners = [
    { userId: "alex", role: "OWNER" as const },
    { userId: "jordan", role: "OWNER" as const },
  ];
  assert.equal(wouldOrphanWorkspace(twoOwners, "alex", "VIEWER"), false);
  assert.equal(wouldOrphanWorkspace(twoOwners, "alex", null), false);
});

test("promoting someone to owner is never orphaning", () => {
  const members = [
    { userId: "alex", role: "OWNER" as const },
    { userId: "sam", role: "EDITOR" as const },
  ];
  assert.equal(wouldOrphanWorkspace(members, "sam", "OWNER"), false);
});

test("a key may only be minted by someone who already has what it carries", () => {
  // The security property: issuing a credential must never grant authority the
  // issuer lacks. A viewer minting an EDITOR-powered key would do exactly that.
  assert.equal(canMintKey("VIEWER"), false);
  assert.equal(canMintKey("EDITOR"), true);
  assert.equal(canMintKey("OWNER"), true);

  // Stated as a rule rather than a constant, so raising what a key can do also
  // raises who may issue one instead of silently opening an escalation.
  assert.equal(canMintKey(KEY_ROLE), true);
  assert.equal(atLeast(KEY_ROLE, "EDITOR"), true);
  assert.equal(atLeast("VIEWER", KEY_ROLE), false);
});

test("minting your own key is not the same as administering everyone's", () => {
  // An editor holds a key but must not see or revoke a colleague's; an owner
  // must, so a departed member's key can be retired.
  assert.equal(canManageAllKeys("EDITOR"), false);
  assert.equal(canManageAllKeys("VIEWER"), false);
  assert.equal(canManageAllKeys("OWNER"), true);

  // Every role that can administer keys can also hold one.
  for (const role of ["VIEWER", "EDITOR", "OWNER"] as const) {
    if (canManageAllKeys(role)) assert.equal(canMintKey(role), true, role);
  }
});

test("key minting tracks edit rights, since both are about writing", () => {
  for (const role of ["VIEWER", "EDITOR", "OWNER"] as const) {
    assert.equal(canMintKey(role), canEdit(role), role);
  }
});

test("a key query is narrowed to the caller unless they administer all keys", () => {
  // An owner gets no extra clause, so the query returns the whole workspace.
  assert.deepEqual(ownKeysOnly("OWNER", "alex"), {});

  // Everyone else is pinned to their own rows. This is the clause that keeps a
  // colleague's credential from being listed, and keeps a revoke aimed at one
  // from matching anything.
  assert.deepEqual(ownKeysOnly("EDITOR", "sam"), { createdById: "sam" });
  assert.deepEqual(ownKeysOnly("VIEWER", "sam"), { createdById: "sam" });

  // The clause must name the caller, never a constant or an empty string — an
  // empty `createdById` would match the keys of nobody, and a missing one
  // would match everybody.
  const scope = ownKeysOnly("EDITOR", "sam");
  assert.equal(scope.createdById, "sam");
  assert.notEqual(scope.createdById, "");
});

test("a key follows its creator's current role, never above KEY_ROLE", () => {
  // Never administration, even for an owner's key.
  assert.equal(effectiveKeyRole("OWNER"), KEY_ROLE);
  assert.equal(effectiveKeyRole("EDITOR"), KEY_ROLE);
  // Demoted after the key was issued: the key becomes read-only with them.
  assert.equal(effectiveKeyRole("VIEWER"), "VIEWER");
  // Removed from the workspace: the key stops working.
  assert.equal(effectiveKeyRole(null), null);
  // A key from before creators were recorded keeps its old access.
  assert.equal(effectiveKeyRole(undefined), KEY_ROLE);
});
