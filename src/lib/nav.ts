// Which navigation surface the reader is currently on.
//
// Pure and import-free, like the other helpers in this directory, so the test
// for it does not have to load `next/navigation` or a React renderer to check
// a string comparison.

export type Surface = { href: string; label: string };

/**
 * Whether `href` is the surface `pathname` belongs to.
 *
 * `/dashboard` is matched exactly. Prefix-matching it would light it up on
 * every page in the app, since every surface lives beneath it — and then two
 * tabs would read as current at once.
 *
 * Everything else also matches its children, so `/dashboard/runs/<id>` keeps
 * "Agent runs" lit while you read one run. The boundary is `${href}/` rather
 * than a bare `startsWith`, so a future `/dashboard/teams` could never light
 * up `/dashboard/team`.
 *
 * A trailing slash on `pathname` is tolerated because a link or a redirect can
 * introduce one, and "/dashboard/" is the same page as "/dashboard".
 */
export function isCurrentSurface(pathname: string, href: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (href === "/dashboard") return path === "/dashboard";
  return path === href || path.startsWith(`${href}/`);
}
