import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

// Builds the publishable `promptops-mcp` package from `src/mcp/index.ts`.
//
// The package exists so an outside user can run the MCP server with
// `npx promptops-mcp` instead of cloning this repo and installing bun. It is
// built rather than hand-written so there is exactly one implementation of the
// five tools: the server, its HTTP client and the credential handling are the
// same code the repo's own `bun run mcp` uses, and a fix lands in both.
//
// Two things the bundle must get right:
//   - `node`, not `bun`. The source shebang is for running from a checkout;
//     an npx user has node and may have never heard of bun.
//   - The SDK and zod stay external, declared as real dependencies, so npm
//     dedupes them and we are not shipping someone else's code inside ours.
//
// Run: bun run mcp:build

// `fileURLToPath`, not `url.pathname`: this project's path contains a space,
// which the URL form percent-encodes into something the filesystem rejects.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "packages", "mcp", "dist", "index.js");

/**
 * Secret-shaped strings that must never end up in a published artifact.
 *
 * The bundler reads `.env` for nothing here, but a `--define` added later, or
 * an import that pulls a constant from the wrong module, would be invisible in
 * review and permanent once published. Failing the build is cheap; unpublishing
 * a leaked credential is not.
 */
const FORBIDDEN: [string, RegExp][] = [
  ["a pops_ API key", /pops_[A-Za-z0-9_-]{10,}/],
  ["a postgres connection string", /postgres(ql)?:\/\/[^\s"']+/],
  ["an AUTH_SECRET assignment", /AUTH_SECRET\s*[:=]\s*["'][^"']+["']/],
  ["an sk- provider key", /\bsk-[A-Za-z0-9_-]{16,}/],
  ["a prisma.io host with credentials", /:\/\/[^\s"'@/]+:[^\s"'@/]+@[^\s"']*prisma\.io/],
];

function main(): void {
  mkdirSync(dirname(OUT), { recursive: true });

  const build = spawnSync(
    "bun",
    [
      "build",
      join("src", "mcp", "index.ts"),
      "--target=node",
      "--format=esm",
      `--outfile=${OUT}`,
      "--external",
      "@modelcontextprotocol/sdk",
      "--external",
      "zod",
    ],
    { cwd: ROOT, stdio: "inherit" },
  );

  if (build.status !== 0) {
    console.error("bundle failed");
    process.exit(1);
  }

  const bundled = readFileSync(OUT, "utf8");

  for (const [what, pattern] of FORBIDDEN) {
    const hit = bundled.match(pattern);
    if (hit) {
      // Deliberately does not print the match: the point is to not write a
      // secret anywhere, including this terminal.
      console.error(
        `\nREFUSING TO BUILD: the bundle contains what looks like ${what}.\n` +
          `Pattern matched at offset ${hit.index}. Find it before publishing.\n`,
      );
      process.exit(1);
    }
  }

  // Replace the source's `#!/usr/bin/env bun` with node's, or add one.
  const body = bundled.startsWith("#!") ? bundled.slice(bundled.indexOf("\n") + 1) : bundled;
  writeFileSync(OUT, `#!/usr/bin/env node\n${body}`);
  chmodSync(OUT, 0o755);

  const kb = (Buffer.byteLength(body) / 1024).toFixed(1);
  console.log(`\npromptops-mcp bundled -> packages/mcp/dist/index.js (${kb} kB)`);
  console.log("secret scan: clean");
}

main();
