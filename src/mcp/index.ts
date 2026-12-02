#!/usr/bin/env bun
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { createClient } from "../cli/client";
import { VERSION, createPromptOpsServer } from "./server";

// The `prompt-ops` MCP server over stdio, run from a checkout:
//
//   bun src/mcp/index.ts      (POPS_URL and POPS_API_KEY in the environment)
//
// `.vscode/mcp.json` points here. The tools live in `server.ts`, shared with
// the hosted endpoint at `/api/mcp`, which is what users of the deployed app
// connect to instead.

// stdout is the JSON-RPC channel. A stray `console.log` corrupts the stream and
// the client reports a protocol error, so diagnostics go to stderr only.
const note = (message: string) => process.stderr.write(`[prompt-ops mcp] ${message}\n`);

async function main(): Promise<void> {
  // Say where we point and whether a key was found, on stderr, because the
  // usual failure is an editor launching this with no environment at all.
  const client = createClient();
  note(
    `v${VERSION} → ${client.url}${client.hasKey ? "" : " (no API key: set POPS_API_KEY)"}`,
  );
  // A fresh client per tool call, as before, so a key rotated in the config
  // file is picked up without restarting the editor.
  await createPromptOpsServer(() => createClient()).connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  note(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
