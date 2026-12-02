# Deploying Prompt Ops

Written for a short-lived demo deployment on a free plan. The app needs a
Node.js server, so any host that runs `next start` works; the steps below use
Vercel's free Hobby plan because it needs no configuration changes.

## Why not Cloudflare

Cloudflare Workers' free plan allows **10 ms of CPU per request**. Signing in
hashes a password with bcrypt (cost 10), which takes roughly 100 ms, so
`/login` and `/api/register` would fail on every attempt. Cloudflare Containers
runs the app unchanged but requires the Workers Paid plan. Neither is a free
path for this app.

## What you need

- The repository on a GitHub account you control. Vercel's Hobby plan cannot
  connect to repositories owned by a GitHub **organization**; a personal
  account is fine. The canonical remote is under a teammate's account, so fork
  it if you are deploying yourself.
- A PostgreSQL connection string. The project already uses Prisma Postgres, so
  you can reuse the existing database or create a second one — see
  [Which database](#which-database).

## Environment variables

Set these in the host's project settings before the first request.
`src/lib/env.ts` validates them at module load and **throws in production** if
either required value is missing, so a misconfigured deploy fails loudly
instead of serving a half-working app.

| Variable        | Required | Notes                                                        |
| --------------- | -------- | ------------------------------------------------------------ |
| `DATABASE_URL`  | Yes      | Pooled connection string. Keep `?sslmode=verify-full`.        |
| `AUTH_SECRET`   | Yes      | Generate a **new** one for production: `bunx auth secret`.    |
| `DIRECT_URL`    | No       | Only if your provider gives a separate direct connection.     |
| `AUTH_URL`      | No       | Vercel detects its own URL. Set it on hosts that do not.      |
| `LLM_BASE_URL`  | No       | See [AI features](#ai-features-in-a-deployment).              |
| `LLM_MODEL`     | No       | Same.                                                        |
| `LLM_API_KEY`   | No       | Same.                                                        |

Do not reuse the development `AUTH_SECRET`. Rotating it invalidates every
existing session, which is what you want between environments.

No OAuth variables are set in this project, so GitHub and Google sign-in are
not offered and there are no redirect URIs to register. If you add them later,
both halves of a pair are required (`src/lib/auth-providers.ts`) and the
callback URL must point at the deployed domain.

## Deploy

1. Fork the repository to your own GitHub account, if it is not already there.
2. On [vercel.com](https://vercel.com), import the fork. Framework detection
   picks up Next.js; leave the build and output settings alone. `bun install`
   is used automatically because `bun.lock` is committed.
3. Add `DATABASE_URL` and `AUTH_SECRET` under **Settings → Environment
   Variables**, scoped to Production.
4. Deploy.

`package.json`'s build script already runs `prisma generate && next build`, and
`postinstall` regenerates the client, so the Prisma client is built on the host.
Nothing extra is needed.

## Which database

`DATABASE_URL` currently points at a cloud Prisma Postgres instance that local
development also uses. If you deploy with that same value, **local development
and the deployment share one database** — prompts you create while developing
appear in the demo, and vice versa.

- **Reuse it** if you want to prepare demo content locally and have it simply
  be there. Simplest, and fine for a graded demo.
- **Create a second database** if you want the demo isolated. Provision it,
  set that connection string as the deployment's `DATABASE_URL`, then apply the
  schema and optionally the sample accounts:

  ```bash
  DATABASE_URL="<new-connection-string>" bunx --bun prisma migrate deploy
  DATABASE_URL="<new-connection-string>" bun run db:seed
  ```

Migrations are **not** applied automatically on deploy. Run `prisma migrate
deploy` yourself against the target database whenever you add a migration.

## Pointing the CLI and MCP server at the deployment

`src/mcp/index.ts` and the `pops` CLI share one HTTP client, which reads
`POPS_URL` from the environment ahead of its stored config
(`src/cli/config.ts`). The default is `http://localhost:3000`, so if you forget
this, your editor keeps talking to localhost and the deployment looks like it
is receiving nothing.

The shortcut: open **How to connect** on the *deployed* dashboard
(`/dashboard/connect`). That page reads the origin it was served from, so the
MCP config and the `auth login` command it prints already name the deployment —
copy them as they are. Its **App URL** field is editable if you need to target a
different instance than the one you are reading it on. `.vscode/mcp.json` asks
for the same URL and defaults to the deployment.

After publishing the package, people outside the team can use
`command: "npx"`, `args: ["-y", "promptops-mcp"]` with the same two environment
values. It needs only Node 20+ and is the same server code, built by
`bun run mcp:build`. See `packages/mcp/README.md`.

Doing it by hand instead — for the **MCP server**, set both values wherever your
editor defines it. These take precedence over the CLI's stored config, which is
what you want for an editor-launched process:

```env
POPS_URL="https://<your-app>.vercel.app"
POPS_API_KEY="pops_..."
```

Get the key either from the deployed app's **Team** page (copy it once — only
its hash is stored), or let the CLI mint and store it for you:

```bash
bun run pops auth login --email you@example.com --url https://<your-app>.vercel.app
bun run pops keys create --name "my laptop" --save
```

`--save` writes the key *and* the URL to `~/.config/promptops/config.json`, so
subsequent `pops` commands target the deployment without any environment
variable. Minting a key requires at least `EDITOR`, and each member should mint
their own — writes made with a key are attributed to whoever created it.

Confirm where the CLI is pointing at any time:

```bash
bun run pops auth status   # prints url, masked key, and warns when env vars win
```

Every route the MCP server and CLI use — `/api/workspaces`, `/api/prompts`,
`/api/prompts/[id]`, `/api/runs`, `/api/snapshots` — authenticates through
`requireCaller*`, which accepts a workspace API key. Only creating a workspace
requires a browser session, which you do in the web UI anyway. A key acts as
`EDITOR` in exactly one workspace and cannot mint another key.

`pops restore` writes files to your own disk, so restoring an agent run's files
still works with the app hosted remotely.

## AI features in a deployment

- **Code generation (`/api/prompts/[id]/generate`) always returns 404 outside
  development.** This is deliberate (`src/app/api/prompts/[id]/generate/route.ts`):
  a deployed instance must not be able to spend API credit. Generation belongs
  in your editor through MCP, so this does not affect the normal workflow.
- **Running a prompt and AI diff analysis are not dev-gated**, but they need a
  provider the deployment can actually reach. A local 9Router URL is not
  reachable from a cloud host, so without cloud-reachable `LLM_*` values these
  return 503 with the setup message. Prompt versioning, history, revert, agent
  runs, team management and analytics do not touch a model and work regardless.

## PDF font tracing

`next.config.ts` sets `outputFileTracingIncludes` for the routes that generate
PDFs. `pdfmake` names its Roboto `.ttf` files as runtime filesystem paths, so
the tracer sees only the module and not the fonts — without this, PDF export
works locally and fails with `ENOENT` once deployed. Do not remove it. To
confirm the fonts survive a build:

```bash
node -e "console.log(require('./.next/server/app/api/prompts/[id]/files/route.js.nft.json').files.filter(f => f.endsWith('.ttf')))"
```

Four paths should print.

## Before you present

```bash
bun run typecheck && bun run lint && bun run test && bun run build
```

Then, against the deployed URL:

- `/` loads, and `/dashboard` redirects to `/login` when signed out.
- Sign in, create a prompt, save an edit, and revert to an earlier version.
- Upload a `.txt` file to a prompt, then download it as PDF — this exercises
  the font tracing above.
- `bun run pops auth status` shows the deployed URL, then `bun run pops prompts`
  returns the deployment's prompts rather than localhost's.

Keep `.env` out of commits; it is gitignored and should stay that way.
