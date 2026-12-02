import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

// Builds the downloadable `pops` CLI into `public/pops.mjs`, so the deployed
// app serves it at `/pops.mjs`.
//
// This is how a user of the hosted app gets `pops` without cloning the repo:
// the "How to connect" page downloads this one file and runs it with Node.
// Everything is bundled in — the CLI's only imports are this repo's own
// modules — so Node 20+ is the whole requirement.
//
// Runs as part of `build` (and `dev`), so the file always matches the source
// it was built from; it is gitignored rather than committed for that reason.
// Same secret scan as `build-mcp-package.ts`: this file is served publicly.
//
// Run: bun run cli:build

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "pops.mjs");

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
    ["build", join("src", "cli", "index.ts"), "--target=node", "--format=esm", `--outfile=${OUT}`],
    { cwd: ROOT, stdio: "inherit" },
  );
  if (build.status !== 0) {
    console.error("pops bundle failed");
    process.exit(1);
  }

  const bundled = readFileSync(OUT, "utf8");
  for (const [what, pattern] of FORBIDDEN) {
    const hit = bundled.match(pattern);
    if (hit) {
      console.error(
        `\nREFUSING TO BUILD: public/pops.mjs contains what looks like ${what}.\n` +
          `Pattern matched at offset ${hit.index}. It would be served publicly.\n`,
      );
      process.exit(1);
    }
  }

  // The source runs under bun; the download runs under node.
  const body = bundled.startsWith("#!") ? bundled.slice(bundled.indexOf("\n") + 1) : bundled;
  writeFileSync(OUT, `#!/usr/bin/env node\n${body}`);

  const kb = (Buffer.byteLength(body) / 1024).toFixed(1);
  console.log(`pops bundled -> public/pops.mjs (${kb} kB), secret scan: clean`);
}

main();
