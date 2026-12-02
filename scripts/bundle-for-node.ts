import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

// Shared bundling for the two artifacts this repo ships to people who do not
// have it checked out: the MCP server (`mcp:build`) and the `pops` CLI
// (`pops:build`).
//
// Both have the same three requirements, which is why this is one function
// rather than two scripts that look alike until one of them is edited:
//
//   - `node`, not `bun`. The sources carry a `#!/usr/bin/env bun` shebang for
//     running from a checkout; a recipient has node and may never have heard
//     of bun.
//   - One implementation. The bundles are built from `src/`, so the server and
//     the CLI an outside user runs are the same code this repo runs, and a fix
//     lands in both without being ported.
//   - The secret scan below. It is the reason to share this file at all: a
//     scanner that exists in one build and not the other is worse than none,
//     because it implies a guarantee that only half the artifacts have.

// `fileURLToPath`, not `url.pathname`: this project's path contains a space,
// which the URL form percent-encodes into something the filesystem rejects.
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Secret-shaped strings that must never end up in a distributed artifact.
 *
 * The bundler reads `.env` for nothing today, but a `--define` added later, or
 * an import that pulls a constant from the wrong module, would be invisible in
 * review and permanent once the file is on npm or a GitHub release. Failing a
 * build is cheap; retracting a leaked credential is not.
 */
const FORBIDDEN: [string, RegExp][] = [
  ["a pops_ API key", /pops_[A-Za-z0-9_-]{10,}/],
  ["a postgres connection string", /postgres(ql)?:\/\/[^\s"']+/],
  ["an AUTH_SECRET assignment", /AUTH_SECRET\s*[:=]\s*["'][^"']+["']/],
  ["an sk- provider key", /\bsk-[A-Za-z0-9_-]{16,}/],
  ["a prisma.io host with credentials", /:\/\/[^\s"'@/]+:[^\s"'@/]+@[^\s"']*prisma\.io/],
];

/**
 * Bundle one entry point into a single node-runnable ESM file.
 *
 * `label` names the artifact in the build output. `external` leaves packages
 * out of the bundle, for an artifact that declares them as real dependencies;
 * omit it to inline everything, which is what a standalone download needs.
 */
export function bundleForNode({
  entry,
  outFile,
  label,
  external = [],
}: {
  entry: string;
  outFile: string;
  label: string;
  external?: string[];
}): void {
  mkdirSync(dirname(outFile), { recursive: true });

  const build = spawnSync(
    "bun",
    [
      "build",
      entry,
      "--target=node",
      "--format=esm",
      `--outfile=${outFile}`,
      ...external.flatMap((name) => ["--external", name]),
    ],
    { cwd: ROOT, stdio: "inherit" },
  );

  if (build.status !== 0) {
    console.error(`\n${label}: bundle failed`);
    process.exit(1);
  }

  const bundled = readFileSync(outFile, "utf8");

  for (const [what, pattern] of FORBIDDEN) {
    const hit = bundled.match(pattern);
    if (hit) {
      // Deliberately does not print the match: the point is to not write a
      // secret anywhere, including this terminal.
      console.error(
        `\nREFUSING TO BUILD ${label}: the bundle contains what looks like ${what}.\n` +
          `Pattern matched at offset ${hit.index}. Find it before distributing.\n`,
      );
      process.exit(1);
    }
  }

  // Replace the source's bun shebang with node's, or add one.
  const body = bundled.startsWith("#!") ? bundled.slice(bundled.indexOf("\n") + 1) : bundled;
  writeFileSync(outFile, `#!/usr/bin/env node\n${body}`);
  chmodSync(outFile, 0o755);

  const kb = (Buffer.byteLength(body) / 1024).toFixed(1);
  console.log(`\n${label} -> ${relative(ROOT, outFile)} (${kb} kB)`);
  console.log("secret scan: clean");
}
