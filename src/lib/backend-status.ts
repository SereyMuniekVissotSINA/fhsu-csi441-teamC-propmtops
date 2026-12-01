import { isAuthConfigured } from "@/lib/env";
import { prisma } from "@/lib/prisma";

// During the dev phase the app has to stay usable with no database and no
// secrets: `/` must render regardless. Pages that need Prisma ask
// here first and show a "not configured" panel instead of throwing.

let cached: { ready: boolean; checkedAt: number } | undefined;

// Long enough that page renders don't each pay for a probe, short enough that
// starting the database mid-session recovers without a restart.
const TTL_MS = 10_000;

export async function isDatabaseReady(): Promise<boolean> {
  if (cached && Date.now() - cached.checkedAt < TTL_MS) return cached.ready;

  let ready: boolean;
  try {
    // Probe application tables too: SELECT 1 succeeds even before migrations.
    await Promise.all([
      // `setupCompletedAt` is selected, not just `id`: the dashboard reads it
      // on every render to decide whether to show the setup guide, so a
      // database still on the migration before it has to report itself as not
      // ready rather than fail mid-render.
      prisma.user.findFirst({ select: { id: true, setupCompletedAt: true } }),
      // `isPersonal` for the same reason as `setupCompletedAt` above: the
      // dashboard splits its workspace tabs on it every render, so a database
      // on the migration before it must report itself not ready.
      prisma.workspace.findFirst({ select: { id: true, isPersonal: true } }),
      prisma.membership.findFirst({ select: { id: true } }),
      prisma.prompt.findFirst({ select: { id: true } }),
      prisma.promptVersion.findFirst({ select: { id: true } }),
      prisma.apiKey.findFirst({ select: { id: true } }),
      // The code-commit tables are probed for the same reason: the prompt page
      // reads them, so a database still on the previous migration has to report
      // itself as not ready rather than fail mid-render.
      prisma.codeCommit.findFirst({ select: { id: true } }),
      prisma.codeFile.findFirst({ select: { id: true } }),
      prisma.promptFile.findFirst({ select: { id: true } }),
      prisma.promptFileVersion.findFirst({ select: { id: true } }),
      // And the agent-run tables, which /dashboard/runs reads, plus the
      // snapshots those runs are filed under.
      prisma.snapshot.findFirst({ select: { id: true } }),
      prisma.agentRun.findFirst({ select: { id: true } }),
      prisma.agentRunFile.findFirst({ select: { id: true } }),
      prisma.usageRecord.findFirst({ select: { id: true } }),
    ]);
    ready = true;
  } catch {
    // Missing file, unapplied migrations, bad DATABASE_URL — all mean the same
    // thing to a caller: don't try to render database-backed content.
    ready = false;
  }

  cached = { ready, checkedAt: Date.now() };
  return ready;
}

/** Bypass the TTL — used right after a migration or seed in dev. */
export function resetDatabaseStatus() {
  cached = undefined;
}

/**
 * True when the app can actually sign someone in — a database to read users
 * from, and the environment NextAuth needs. Pages behind auth check this before
 * touching `auth()`, which would otherwise fail without AUTH_SECRET.
 */
export async function isAuthReady(): Promise<boolean> {
  return isAuthConfigured() && (await isDatabaseReady());
}
