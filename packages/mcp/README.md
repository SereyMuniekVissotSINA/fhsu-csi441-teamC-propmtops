# promptops-mcp

MCP server for [Prompt Ops](https://github.com/SereyMuniekVissotSINA/fhsu-csi441-teamC-propmtops) — gives an editor agent access to a shared, version-controlled prompt library.

This package is prepared for npm publication. The `npx` examples below will
work once `promptops-mcp` has been published.

Needs Node 20+. Nothing to clone, no database, no build.

## Setup

You need two values from your Prompt Ops instance:

- **the app URL**, e.g. `https://your-app.vercel.app`
- **a workspace API key** — sign in, then **Generate API key** on the dashboard. It is shown once.

Add this to your MCP client's config:

```json
{
  "servers": {
    "prompt-ops": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "promptops-mcp"],
      "env": {
        "POPS_URL": "https://your-app.vercel.app",
        "POPS_API_KEY": "pops_your_key_here"
      }
    }
  }
}
```

VS Code users: keep the key out of the file by using an input.

```json
{
  "inputs": [
    { "id": "pops-key", "type": "promptString", "description": "Prompt Ops API key", "password": true }
  ],
  "servers": {
    "prompt-ops": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "promptops-mcp"],
      "env": { "POPS_URL": "https://your-app.vercel.app", "POPS_API_KEY": "${input:pops-key}" }
    }
  }
}
```

If you already use the `pops` CLI, the server falls back to the key and URL it
stored in `~/.config/promptops/config.json`, so the `env` block is optional.

Check it from a terminal — it prints where it points, on stderr, and waits:

```bash
POPS_URL=https://your-app.vercel.app POPS_API_KEY=pops_… npx -y promptops-mcp
# [prompt-ops mcp] v0.1.0 → https://your-app.vercel.app
```

## Tools

| Tool | What it does |
| --- | --- |
| `list_prompts` | id, title, version count, workspace |
| `get_prompt` | current body, tags, `{{variables}}`, version history |
| `create_prompt` | saves a new prompt |
| `append_version` | appends a version; omitted fields carry forward |
| `compose` | fills `{{variables}}` and returns the text — stores nothing |

Prompt history is **append-only**: `append_version` never edits a version in
place and there is no undo.

## What this can and cannot do

A workspace API key is scoped to **one workspace** and acts as an **EDITOR**
there. It cannot manage members, mint other keys, or delete a prompt. Running a
prompt against a model is deliberately absent too — the calling agent already
has its own model.

The server is only an HTTP client of your instance. It never connects to your
database and never needs database credentials.

## Security notes

- The key is read from the environment or from `~/.config/promptops/config.json`
  (written `0600`). There is **no `--key` flag**, because command-line arguments
  are visible to other processes via `ps`.
- Sending the key over plaintext HTTP to a non-loopback host is **refused**. Use
  `https`, or set `POPS_ALLOW_INSECURE_HTTP=1` for a host on a network you trust.
- The key is never written to stdout or stderr. Diagnostics name the host only.
- stdout carries JSON-RPC exclusively; all logging goes to stderr.

Revoke a key any time from the dashboard — it stops working immediately.
