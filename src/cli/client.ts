import { loadConfig } from "./config";

// The HTTP layer. Every route answers `{ error }` with a meaningful status, so
// the CLI's job is to surface that text rather than invent its own wording.

export class CliError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "CliError";
  }
}

/** Hosts where plaintext HTTP cannot be observed by anyone else. */
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0"]);

function isLoopback(parsed: URL): boolean {
  return LOOPBACK.has(parsed.hostname);
}

let warnedAboutUserinfo = false;

/**
 * The target, with any embedded credentials removed.
 *
 * `https://user:pass@host` is a valid URL, and `POPS_URL` is a plain string
 * nobody validates — so without this, `auth status`, `whoami` and the MCP
 * server's startup line would each print those credentials to a terminal or an
 * editor's log. Bearer keys are the only auth this API accepts, so userinfo is
 * never meaningful here and dropping it cannot break a working setup.
 */
export function sanitizeTarget(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // Not parseable: hand it back untouched so `send` can report it by name.
    return url;
  }
  if (!parsed.username && !parsed.password) return url;

  parsed.username = "";
  parsed.password = "";
  // Once per process: `createClient` is called per command and per MCP tool
  // call, and repeating this would bury the line it is meant to stand out from.
  if (!warnedAboutUserinfo) {
    warnedAboutUserinfo = true;
    process.stderr.write(
      "[prompt-ops] Ignoring the credentials embedded in the app URL; use an API key instead.\n",
    );
  }
  return parsed.toString().replace(/\/+$/, "");
}

/**
 * Refuse to put a credential somewhere it can be read off the wire.
 *
 * A workspace key is a bearer token: whoever sees it holds EDITOR rights in
 * that workspace until it is revoked. Over plaintext HTTP to a remote host it
 * is visible to every hop in between, so this is a hard stop rather than a
 * warning. Loopback is exempt — nothing else can see it — and
 * `POPS_ALLOW_INSECURE_HTTP=1` exists for someone self-hosting on a trusted
 * LAN who has decided otherwise.
 */
export function assertCredentialCanTravel(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new CliError(
      `"${url}" is not a valid URL. Set POPS_URL to the app's address, e.g. https://example.com.`,
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new CliError(`Unsupported scheme "${parsed.protocol}" — use http or https.`);
  }

  if (
    parsed.protocol === "http:" &&
    !isLoopback(parsed) &&
    process.env.POPS_ALLOW_INSECURE_HTTP !== "1"
  ) {
    throw new CliError(
      `Refusing to send your API key over plaintext HTTP to ${parsed.host}.\n` +
        "Use https, or set POPS_ALLOW_INSECURE_HTTP=1 if this host is on a network you trust.",
    );
  }
}

export type Client = {
  url: string;
  hasKey: boolean;
  hasSession: boolean;
  /** Authenticated with the workspace key: everything in the normal workflow. */
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
  /** Authenticated with the stored session cookie: the owner-only routes. */
  sessionRequest: <T>(path: string, init?: RequestInit) => Promise<T>;
};

export function createClient(
  overrides: { url?: string; key?: string; session?: string } = {},
): Client {
  const config = loadConfig();
  // Sanitized once, here, so every caller that prints `client.url` is safe
  // without each of them having to remember.
  const url = sanitizeTarget(overrides.url ?? config.url);
  const key = overrides.key ?? config.key;
  const session = overrides.session ?? config.session;

  async function send<T>(path: string, init: RequestInit, auth: HeadersInit): Promise<T> {
    // Both callers below carry a credential, so this is checked for all of them.
    assertCredentialCanTravel(url);

    let response: Response;
    try {
      response = await fetch(`${url}${path}`, {
        ...init,
        headers: {
          ...auth,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...init.headers,
        },
        // Generation can legitimately take a while; the server caps the model
        // call at 60 seconds and we allow for the round trip around it.
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new CliError("Request timed out.");
      }
      // `bun run dev` is only useful advice when the target is this machine.
      // Telling someone pointed at a deployment to start a dev server sends
      // them after the wrong problem entirely.
      let local = false;
      try {
        local = isLoopback(new URL(url));
      } catch {
        local = false;
      }
      throw new CliError(
        local
          ? `Cannot reach ${url}. Is the app running? Start it with \`bun run dev\`.`
          : `Cannot reach ${url}. Check the URL is right and the app is deployed and reachable.`,
      );
    }

    const text = await response.text();
    const data = text ? safeJson(text) : null;

    if (!response.ok) {
      const message =
        data && typeof data === "object" && "error" in data
          ? String((data as { error: unknown }).error)
          : `Request failed (HTTP ${response.status}).`;
      throw new CliError(message, response.status);
    }

    return data as T;
  }

  return {
    url,
    hasKey: Boolean(key),
    hasSession: Boolean(session),
    async request<T>(path: string, init: RequestInit = {}): Promise<T> {
      if (!key) {
        throw new CliError(
          "No API key. Run `pops auth login --key pops_…`, or set POPS_API_KEY.\n" +
            "No key yet? Sign in with `pops auth login --email you@example.com`,\n" +
            "then mint one with `pops keys create --name \"my laptop\" --save`.",
        );
      }
      return send<T>(path, init, { Authorization: `Bearer ${key}` });
    },
    async sessionRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
      if (!session) {
        throw new CliError(
          "This needs you signed in with your password, not an API key.\n" +
            "Run `pops auth login --email you@example.com` first.",
        );
      }
      // A cookie-authenticated request is the one shape a CSRF guard cares
      // about, so send the Origin a browser would and keep these routes usable
      // if one is added to them.
      return send<T>(path, init, { Cookie: session, Origin: url });
    },
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // An HTML error page, usually: a route that 404'd before reaching a handler.
    return null;
  }
}
