import assert from "node:assert/strict";
import test from "node:test";

import { initialsOf } from "./initials";
import { hasSessionCookie, SESSION_IDLE_SECONDS, SESSION_MAX_SECONDS, sessionExpired } from "./session-policy";
import { changePasswordSchema, updateProfileSchema } from "./validations";

test("the idle timeout is shorter than the absolute limit", () => {
  assert.equal(SESSION_IDLE_SECONDS, 30 * 60);
  assert.ok(SESSION_IDLE_SECONDS < SESSION_MAX_SECONDS);
});

test("a session ends once it passes the absolute limit", () => {
  const now = Date.UTC(2026, 10, 28, 12);
  assert.equal(sessionExpired(now - 60_000, now), false);
  assert.equal(sessionExpired(now - SESSION_MAX_SECONDS * 1000 + 1, now), false);
  assert.equal(sessionExpired(now - SESSION_MAX_SECONDS * 1000, now), true);
});

test("a token without a sign-in time is treated as expired", () => {
  assert.equal(sessionExpired(undefined), true);
  assert.equal(sessionExpired(Number.NaN), true);
});

test("session cookies are recognised in plain, secure, and chunked forms", () => {
  assert.equal(hasSessionCookie(["authjs.session-token"]), true);
  assert.equal(hasSessionCookie(["__Secure-authjs.session-token"]), true);
  assert.equal(hasSessionCookie(["authjs.session-token.0", "authjs.session-token.1"]), true);
  assert.equal(hasSessionCookie(["authjs.csrf-token", "authjs.callback-url"]), false);
  assert.equal(hasSessionCookie([]), false);
});

test("initials come from the name, then the email", () => {
  assert.equal(initialsOf("Alex Morgan", "a@x.com"), "AM");
  assert.equal(initialsOf("  serey  muniek  vissot ", null), "SV");
  assert.equal(initialsOf("Keng", null), "KE");
  assert.equal(initialsOf(null, "viewer@promptops.local"), "V");
  assert.equal(initialsOf("", ""), "?");
});

test("profile updates trim input and validate the email", () => {
  const ok = updateProfileSchema.parse({ name: "  Alex ", email: " alex@example.com " });
  assert.deepEqual(ok, { name: "Alex", email: "alex@example.com", currentPassword: "" });
  assert.equal(updateProfileSchema.safeParse({ name: "A", email: "alex@example.com" }).success, false);
  assert.equal(updateProfileSchema.safeParse({ name: "Alex", email: "not-an-email" }).success, false);
});

test("a new password must be long enough, confirmed, and different", () => {
  const valid = { currentPassword: "old-password", newPassword: "new-password", confirmPassword: "new-password" };
  assert.equal(changePasswordSchema.safeParse(valid).success, true);

  const short = changePasswordSchema.safeParse({ ...valid, newPassword: "short", confirmPassword: "short" });
  assert.equal(short.success, false);

  const mismatch = changePasswordSchema.safeParse({ ...valid, confirmPassword: "other-password" });
  assert.equal(mismatch.success, false);
  assert.equal(mismatch.error?.issues[0]?.path[0], "confirmPassword");

  const same = changePasswordSchema.safeParse({ currentPassword: "same-password", newPassword: "same-password", confirmPassword: "same-password" });
  assert.equal(same.success, false);
  assert.equal(same.error?.issues[0]?.path[0], "newPassword");

  assert.equal(changePasswordSchema.safeParse({ ...valid, newPassword: "x".repeat(73), confirmPassword: "x".repeat(73) }).success, false);
});
