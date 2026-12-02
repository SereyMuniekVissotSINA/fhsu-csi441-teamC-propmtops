import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { createClient } from "@/cli/client";
import { appUrl } from "@/lib/app-url";
import { createPromptOpsServer } from "@/mcp/server";

// The prompt-ops MCP server, hosted: what an editor connects to when it uses
// the deployed app rather than a checkout.
//
//   URL:     <this app>/api/mcp
//   Header:  Authorization: Bearer pops_…   (a workspace API key)
//
// Same five tools as the stdio server — both come from `createPromptOpsServer`.
// Stateless Streamable HTTP with JSON responses: every POST carries its own
// key and gets a fresh server, so there is no session to keep between
// serverless invocations and nothing to clean up.
//
// The tools reach the data through this app's own HTTP API with the caller's
// key, exactly as the stdio server does from a laptop. That keeps workspace
// scoping, the append-only rules and authorship in the routes that enforce
// them, instead of in a second implementation here.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEY = /^Bearer\s+(pops_[A-Za-z0-9_-]+)\s*$/i;

function rpcError(status: number, message: string): Response {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function handle(request: Request): Promise<Response> {
  const key = request.headers.get("authorization")?.match(KEY)?.[1];
  if (!key) {
    return rpcError(
      401,
      "Send your Prompt Ops workspace API key as the header Authorization: Bearer pops_…",
    );
  }

  const origin = await appUrl();
  const server = createPromptOpsServer(() => createClient({ url: origin, key }));
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export { handle as GET, handle as POST, handle as DELETE };
