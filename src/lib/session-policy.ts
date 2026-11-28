// How long a sign-in lasts. Kept free of Prisma, bcrypt and env access so the
// edge proxy (`src/proxy.ts`, via `src/auth.config.ts`) can import it.

/**
 * Idle timeout. The proxy re-signs the session cookie on every page request,
 * so this is "time since the user last did something", not time since login.
 */
export const SESSION_IDLE_SECONDS = 30 * 60;

/**
 * Absolute limit. Even an active session ends this long after sign-in, so a
 * browser left open on a shared machine does not stay signed in forever.
 */
export const SESSION_MAX_SECONDS = 12 * 60 * 60;

/**
 * Whether a session that began at `loginAt` (epoch milliseconds) has outlived
 * the absolute limit. A missing `loginAt` means the token predates this policy
 * — those were 30-day tokens — so it is treated as expired and the user signs
 * in again.
 */
export function sessionExpired(loginAt: number | undefined, now = Date.now()): boolean {
  if (typeof loginAt !== "number" || !Number.isFinite(loginAt)) return true;
  return now - loginAt >= SESSION_MAX_SECONDS * 1000;
}

/** Cookie names Auth.js uses for the session (plain and `__Secure-`, possibly chunked). */
export function hasSessionCookie(names: Iterable<string>): boolean {
  for (const name of names) {
    if (/^(__Secure-)?authjs\.session-token(\.\d+)?$/.test(name)) return true;
  }
  return false;
}
