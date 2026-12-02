import { join } from "node:path";

import { bundleForNode, ROOT } from "./bundle-for-node";

// Builds `pops` as a single node-runnable file, for people who need the CLI but
// do not have this repo checked out.
//
// Why this exists rather than an npm package: the CLI's own package is
// `private: true` with a `bin` pointing at `src/cli/index.ts` — raw TypeScript
// using `@/` path aliases that only bun and tsx resolve — so there has never
// been anything an outside user could install. The result was people being told
// to run `pops …` and getting "'pops' is not recognized".
//
// The output is attached to a GitHub release and run directly:
//
//   node pops.mjs auth login --key pops_… --url https://your-app.example
//   node pops.mjs whoami
//
// No npm account, no bun, no clone, and nothing claimed on a public registry.
// The tradeoff against publishing is that updates are a manual re-download.
//
// `.mjs`, not `.js`, on purpose: the bundle is ESM and this repo has no
// `"type": "module"`, so a `.js` file here would be loaded as CommonJS and fail
// at the first `import`. The extension is what makes it runnable standalone.
//
// Nothing is left external — a download has no `node_modules` to resolve
// against, so everything the CLI uses is inlined.
//
// Run: bun run pops:build

function main(): void {
  bundleForNode({
    entry: join("src", "cli", "index.ts"),
    outFile: join(ROOT, "release", "pops.mjs"),
    label: "pops CLI",
  });

  console.log(
    "\nAttach release/pops.mjs to a GitHub release. Recipients need Node 20+ and run:\n" +
      "  node pops.mjs auth login --key pops_… --url <your app URL>\n" +
      "  node pops.mjs whoami",
  );
}

main();
