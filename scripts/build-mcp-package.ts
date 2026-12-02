import { join } from "node:path";

import { bundleForNode, ROOT } from "./bundle-for-node";

// Builds the publishable `promptops-mcp` package from `src/mcp/index.ts`.
//
// The package exists so an outside user can run the MCP server with
// `npx promptops-mcp` instead of cloning this repo and installing bun. It is
// built rather than hand-written so there is exactly one implementation of the
// five tools: the server, its HTTP client and the credential handling are the
// same code the repo's own `bun run mcp` uses, and a fix lands in both.
//
// The SDK and zod stay external, declared as real dependencies in
// `packages/mcp/package.json`, so npm dedupes them and we are not shipping
// someone else's code inside ours. That is the one difference from
// `pops:build`, whose output is a standalone download with no `node_modules`
// to resolve against.
//
// Run: bun run mcp:build

function main(): void {
  bundleForNode({
    entry: join("src", "mcp", "index.ts"),
    outFile: join(ROOT, "packages", "mcp", "dist", "index.js"),
    label: "promptops-mcp",
    external: ["@modelcontextprotocol/sdk", "zod"],
  });
}

main();
