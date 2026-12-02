// The install and connect commands "How to connect" prints
// (`src/components/setup-guide.tsx`), plus the platform helpers the Setup
// walkthrough shares with it. Installing `pops` and connecting an agent live
// only on "How to connect"; Setup links there rather than repeating them.
//
// Every command targets the deployed app: `pops` is
// downloaded from it (`/pops.mjs`, built from `src/cli` on each deploy) and the
// agent connects to its hosted MCP endpoint (`/api/mcp`). Nothing here assumes
// a checkout of the repository.

export type Platform = "windows" | "macos";

/** Guess the reader's platform from a request's user agent. */
export function platformFromUserAgent(userAgent: string): Platform {
  return /Windows/i.test(userAgent) ? "windows" : "macos";
}

export const SHELL_NAME: Record<Platform, string> = {
  windows: "PowerShell",
  macos: "Terminal",
};

/**
 * Download `pops` and add a `pops` command to the shell.
 *
 * The PowerShell profile line starts with a newline: appending to a profile
 * that does not end in one would otherwise glue `function pops` onto its last
 * line and break both.
 */
export function popsInstallCommands(platform: Platform, site: string): string {
  return platform === "windows"
    ? [
        'New-Item -ItemType Directory -Force "$HOME\\.promptops" | Out-Null',
        `Invoke-WebRequest ${site}/pops.mjs -OutFile "$HOME\\.promptops\\pops.mjs"`,
        "if (!(Test-Path $PROFILE)) { New-Item -ItemType File -Path $PROFILE -Force | Out-Null }",
        `"\`nfunction pops { node '$HOME\\.promptops\\pops.mjs' @args }" | Add-Content $PROFILE`,
        ". $PROFILE",
      ].join("\n")
    : [
        `mkdir -p ~/.promptops && curl -fsSL ${site}/pops.mjs -o ~/.promptops/pops.mjs`,
        `echo 'alias pops="node ~/.promptops/pops.mjs"' >> ~/.zshrc`,
        "source ~/.zshrc",
      ].join("\n");
}

/** Store an existing key (and the app's address) for `pops`. */
export function popsLoginCommands(site: string, key: string): string {
  return [`pops auth login --key ${key} --url ${site}`, "pops whoami"].join("\n");
}

/** Connect Claude Code to the hosted MCP endpoint, for every project. */
export function claudeMcpCommands(site: string, key: string): string {
  return [
    `claude mcp add --transport http --scope user prompt-ops ${site}/api/mcp --header "Authorization: Bearer ${key}"`,
    "claude mcp list",
  ].join("\n");
}

/** Connect Codex: the key goes in an environment variable Codex reads it from. */
export function codexMcpCommands(platform: Platform, site: string, key: string): string {
  return (
    platform === "windows"
      ? [`setx POPS_API_KEY "${key}"`, `$env:POPS_API_KEY = "${key}"`]
      : [`echo 'export POPS_API_KEY="${key}"' >> ~/.zshrc`, `export POPS_API_KEY="${key}"`]
  )
    .concat([
      `codex mcp add prompt-ops --url ${site}/api/mcp --bearer-token-env-var POPS_API_KEY`,
      "codex mcp list",
    ])
    .join("\n");
}
