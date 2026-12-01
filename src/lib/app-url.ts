import { headers } from "next/headers";

// Where this app is being served from, for the commands it prints back.
//
// A key reveal is only useful if the command beside it names the right host:
// someone running on :3001, or reaching a deployment, must not be handed
// `http://localhost:3000`. Derived per request rather than from a constant,
// because the app does not otherwise know its own address — `AUTH_URL` is
// optional and usually unset in development.
//
// Server-only: `next/headers` is unavailable in a client component.

/** The request's own origin, with no trailing slash. */
export async function appUrl(): Promise<string> {
  // An explicit AUTH_URL is the operator saying what the address is, so it
  // outranks anything inferred from the request.
  const configured = process.env.AUTH_URL?.trim();
  if (configured) return stripTrailingSlash(configured);

  const incoming = await headers();

  // `host` is what this app was reached at; `origin` is what the browser
  // believes. Prefer the former, since it is the one a terminal on the same
  // machine can also reach. The forwarded variants come first for the case
  // where a proxy sits in front.
  const host = incoming.get("x-forwarded-host") ?? incoming.get("host");
  if (host) {
    const proto = incoming.get("x-forwarded-proto") ?? "http";
    return stripTrailingSlash(`${proto}://${host}`);
  }

  const origin = incoming.get("origin");
  return origin ? stripTrailingSlash(origin) : "http://localhost:3000";
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}
