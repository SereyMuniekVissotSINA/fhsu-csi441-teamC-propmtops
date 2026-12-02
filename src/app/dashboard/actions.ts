"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { signOut } from "@/auth";
// The CLI's own config reader/writer. Importing it here is what lets the
// browser hand a key straight to the terminal — see `connectThisMachineAction`.
import { loadConfig, maskKey, updateConfig } from "@/cli/config";
import { generateApiKey } from "@/lib/api-keys";
import { appUrl } from "@/lib/app-url";
import { AuthzError, requireMember, requireSession } from "@/lib/authz";
import { KEY_ROLE } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import {
  createApiKeySchema,
  createWorkspaceSchema,
  deleteWorkspaceSchema,
  updatePromptSchema,
} from "@/lib/validations";

export type FormState = { error?: string; success?: boolean };

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

function messageOf(error: unknown) {
  if (error instanceof AuthzError) return error.message;
  console.error(error);
  return "Something went wrong. Please try again.";
}

export type WorkspaceCreatedState = FormState & {
  /** The team key's plaintext — present once, right after creation. */
  key?: string;
  slug?: string;
  name?: string;
  /** This app's own address, so the reveal panel can name the right host. */
  url?: string;
};

/**
 * Create a (team) workspace with the creator as OWNER, and mint its first
 * workspace API key — the "team key" — in the same transaction, so a new
 * workspace is immediately usable from the CLI, the MCP server, and apps that
 * report usage. The key is returned once for the form to reveal; only its
 * hash is stored.
 */
export async function createWorkspaceAction(
  _previous: WorkspaceCreatedState,
  formData: FormData,
): Promise<WorkspaceCreatedState> {
  const parsed = createWorkspaceSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a workspace name." };
  }

  try {
    const session = await requireSession();
    const { key, hashedKey, prefix } = generateApiKey();
    const slug = await uniqueSlug(parsed.data.name);
    const workspace = await prisma.workspace.create({
      data: {
        name: parsed.data.name,
        slug,
        members: { create: { userId: session.user.id, role: "OWNER" } },
        apiKeys: {
          create: { name: "Team key", hashedKey, prefix, createdById: session.user.id },
        },
      },
      select: { slug: true, name: true },
    });

    revalidatePath("/dashboard");
    return { success: true, key, slug: workspace.slug, name: workspace.name, url: await appUrl() };
  } catch (error) {
    return { error: messageOf(error) };
  }
}

/**
 * Delete a workspace and everything inside it.
 *
 * Lives here beside `createWorkspaceAction` rather than with the team actions:
 * creating and deleting a workspace are the same concern, and the control is
 * offered on the dashboard as well as the Team page, so neither surface should
 * have to reach into the other's folder for it.
 *
 * The heaviest operation in the product. Prompts, their versions, generated-code
 * commits, agent runs, snapshots, API keys and every membership cascade with it
 * (`onDelete: Cascade` in schema.prisma), so this removes other people's work,
 * not just the owner's. Nothing about it is append-only and there is no undo.
 *
 * That is why the confirmation is the workspace's own name rather than the
 * second click `deletePromptAction` is happy with: a click is cheap enough to
 * make by accident, and a prompt is one row's worth of regret where this is the
 * whole workspace's.
 *
 * Deliberately not guarded: deleting your last workspace is allowed. The
 * dashboard already renders a "No workspaces yet" state with a create form, so
 * it is a recoverable place to end up, and refusing would be a rule the product
 * does not otherwise have.
 */
export async function deleteWorkspaceAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = deleteWorkspaceSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Type the workspace name to confirm." };
  }
  const { workspaceId, confirm } = parsed.data;

  try {
    // OWNER rather than EDITOR: an editor writes prompts, but ending the
    // workspace everyone else works in is administrative. Whoever creates a
    // workspace is made its owner, so this is what "delete the one you made"
    // resolves to. `requireMember` authenticates before it looks anything up,
    // and answers 404 to a non-member so the id is not confirmed to exist.
    await requireMember(workspaceId, "OWNER");

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { name: true },
    });
    if (!workspace) throw new AuthzError(404, "Workspace not found.");

    // Re-checked on the server, not just in the form: a typed confirmation that
    // only the browser enforces is decoration.
    if (confirm !== workspace.name) {
      return { error: `That does not match. Type “${workspace.name}” exactly to confirm.` };
    }

    await prisma.workspace.delete({ where: { id: workspaceId } });
  } catch (error) {
    return { error: messageOf(error) };
  }

  // Outside the try, as in `deletePromptAction`: `redirect` signals itself by
  // throwing, and every workspace-scoped page just lost the one it was showing.
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/team");
  revalidatePath("/dashboard/explorer");
  revalidatePath("/dashboard/runs");
  revalidatePath("/dashboard/analytics");
  redirect("/dashboard");
}

export type ConnectMachineState = FormState & {
  /** Where the credentials were written, so the panel can name the file. */
  path?: string;
  /** The new key, masked. The plaintext never leaves the server here. */
  masked?: string;
  /** What it displaced, masked — null when the CLI had no key before. */
  replaced?: string | null;
  workspaceSlug?: string;
};

/**
 * Mint a key and write it straight into the CLI's config file, so the terminal
 * is authenticated without anything being copied or pasted.
 *
 * This works only because the app is local: in development the Next server is
 * a Node process on the same machine as the `pops` CLI, sharing a home
 * directory, so it can write `~/.config/promptops/config.json` itself. That is
 * also exactly why it is gated to development — on a deployed instance the
 * "machine" is the server, and this would write credentials into the host's
 * home directory, not the visitor's. Same reasoning as the generate route, and
 * the same `NODE_ENV` check.
 *
 * The plaintext key is deliberately never returned. Unlike `createApiKeyAction`
 * there is nothing for the reader to do with it: the file is already written,
 * so putting the secret on screen would add exposure and no capability.
 */
export async function connectThisMachineAction(
  _previous: ConnectMachineState,
  formData: FormData,
): Promise<ConnectMachineState> {
  if (process.env.NODE_ENV !== "development") {
    return {
      error:
        "Connecting this machine is available in development only — the server would be writing to its own home directory, not yours.",
    };
  }

  const workspaceId = String(formData.get("workspaceId") ?? "");

  try {
    // Same bar as minting any key: a key carries its creator's authority.
    const { session } = await requireMember(workspaceId, KEY_ROLE);

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { slug: true },
    });
    if (!workspace) throw new AuthzError(404, "Workspace not found.");

    // Read before writing, so the panel can say what it displaced. Replacing
    // the stored key silently is how someone ends up pushing to a workspace
    // they stopped looking at.
    const previous = loadConfig().key;

    const { key, hashedKey, prefix } = generateApiKey();
    await prisma.apiKey.create({
      data: {
        workspaceId,
        name: "This machine",
        hashedKey,
        prefix,
        createdById: session.user.id,
      },
      select: { id: true },
    });

    // Both halves together: a key without the URL leaves the CLI pointed at
    // whatever it was pointed at before, which is the failure this exists to
    // remove.
    const path = updateConfig({ url: await appUrl(), key });

    revalidatePath("/dashboard/team");
    return {
      success: true,
      path,
      masked: maskKey(key),
      replaced: previous ? maskKey(previous) : null,
      workspaceSlug: workspace.slug,
    };
  } catch (error) {
    return { error: messageOf(error) };
  }
}

/**
 * Create another personal workspace, owned by the caller alone.
 *
 * Unlike `createWorkspaceAction` no key is minted with it: a personal
 * workspace is private scratch space, the same shape registration makes, and
 * its owner can mint their own key from the dashboard when they want the CLI
 * pointed at it. Session-only via `requireSession`, so an API key cannot use
 * this to create workspaces.
 */
export async function createPersonalWorkspaceAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = createWorkspaceSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a workspace name." };
  }

  let slug: string;
  try {
    const session = await requireSession();
    const workspace = await prisma.workspace.create({
      data: {
        name: parsed.data.name,
        slug: await uniqueSlug(parsed.data.name),
        isPersonal: true,
        members: { create: { userId: session.user.id, role: "OWNER" } },
      },
      select: { slug: true },
    });
    slug = workspace.slug;
  } catch (error) {
    return { error: messageOf(error) };
  }

  // Outside the try: `redirect` signals itself by throwing. Landing on the new
  // workspace also moves the dashboard onto the Personal tab, since the tab
  // follows the active workspace.
  revalidatePath("/dashboard");
  redirect(`/dashboard?workspace=${slug}`);
}

export async function savePromptAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");

  const parsed = updatePromptSchema.safeParse({
    title: formData.get("title"),
    body: formData.get("body"),
    tags: formData.get("tags") ?? "",
    note: formData.get("note") || "Updated prompt",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  try {
    const prompt = await prisma.prompt.findUnique({
      where: { id },
      select: { workspaceId: true },
    });
    if (!prompt) throw new AuthzError(404, "Prompt not found.");

    const { session } = await requireMember(prompt.workspaceId, "EDITOR");
    const { title, body, tags, note } = parsed.data;

    // Append a version rather than overwrite — that is what makes history work.
    await prisma.prompt.update({
      where: { id },
      data: {
        title,
        versions: { create: { title, body, tags, note, authorId: session.user.id } },
      },
    });
  } catch (error) {
    return { error: messageOf(error) };
  }

  revalidatePath(`/dashboard/prompts/${id}`);
  revalidatePath("/dashboard");
  return { success: true };
}

/**
 * Delete a prompt outright.
 *
 * This is the one destructive operation in the product, and it is deliberately
 * not an append: a prompt's versions and the code commits generated from it all
 * cascade with it (see `onDelete` in schema.prisma). Append-only governs edits
 * — restoring an old version writes a new one — but a prompt the workspace no
 * longer wants should not have to live forever to preserve that.
 *
 * EDITOR is the bar, matching `DELETE /api/prompts/[id]`, so a viewer cannot
 * reach it even by posting the form directly.
 */
export async function deletePromptAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");

  let slug: string;
  try {
    // Session first: looking the prompt up before authenticating would answer
    // "does this id exist?" for anyone, since a missing row returns 404 where a
    // real one returns 401.
    await requireSession();

    const prompt = await prisma.prompt.findUnique({
      where: { id },
      select: { workspaceId: true, workspace: { select: { slug: true } } },
    });
    if (!prompt) throw new AuthzError(404, "Prompt not found.");

    await requireMember(prompt.workspaceId, "EDITOR");
    await prisma.prompt.delete({ where: { id } });
    slug = prompt.workspace.slug;
  } catch (error) {
    return { error: messageOf(error) };
  }

  // Outside the try, as above: redirect signals itself by throwing.
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/explorer");
  redirect(`/dashboard?workspace=${slug}`);
}

/**
 * Ask for an agent run to be undone, or withdraw that request.
 *
 * Deliberately not an undo. Nothing in the browser can write to a developer's
 * working directory, and nothing in this project should be able to reach into
 * one on its own, so this only stamps the request on the run; `pops restore`
 * running on the machine that holds the files is what rewrites anything, and it
 * reports back through `POST /api/runs/[id]/restore`.
 *
 * The run itself is never edited — the log still says what the agent did after
 * the change has been undone.
 *
 * EDITOR is the bar, matching that route: asking for an undo is a write to the
 * project, so a viewer can read the diff and nothing more.
 */
export async function requestRestoreAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const cancel = formData.get("cancel") === "1";

  try {
    // Session first, as in `deletePromptAction`: looking the run up before
    // authenticating would answer "does this id exist?" for anyone.
    const session = await requireSession();

    const run = await prisma.agentRun.findUnique({
      where: { id },
      select: { workspaceId: true },
    });
    if (!run) throw new AuthzError(404, "Run not found.");

    await requireMember(run.workspaceId, "EDITOR");

    await prisma.agentRun.update({
      where: { id },
      data: cancel
        ? { restoreRequestedAt: null, restoreRequestedById: null }
        : {
            restoreRequestedAt: new Date(),
            restoreRequestedById: session.user.id,
            // Asking again after an undo was already applied is a fresh
            // request, not a stale one, so the old stamp is cleared.
            restoredAt: null,
          },
    });
  } catch (error) {
    return { error: messageOf(error) };
  }

  revalidatePath(`/dashboard/runs/${id}`);
  revalidatePath("/dashboard/runs");
  // The dashboard shows the same log, so it goes stale with this page.
  revalidatePath("/dashboard");
  return {};
}

/**
 * Retire a snapshot, or bring it back.
 *
 * A snapshot with runs under it cannot be deleted — those runs are the record
 * of what an agent changed — so archiving is how a finished branch leaves the
 * pickers and the chips with its history intact. `onDelete: Restrict` in the
 * schema is the backstop; this is the way out that does not need one.
 */
export async function archiveSnapshotAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const unarchive = formData.get("unarchive") === "1";

  try {
    await requireSession();
    const snapshot = await prisma.snapshot.findUnique({
      where: { id },
      select: { workspaceId: true },
    });
    if (!snapshot) throw new AuthzError(404, "Snapshot not found.");

    await requireMember(snapshot.workspaceId, "EDITOR");
    await prisma.snapshot.update({
      where: { id },
      data: { archivedAt: unarchive ? null : new Date() },
    });
  } catch (error) {
    return { error: messageOf(error) };
  }

  revalidatePath("/dashboard/runs");
  // The dashboard shows the same log, so it goes stale with this page.
  revalidatePath("/dashboard");
  return {};
}

/**
 * Delete a snapshot that nothing is filed under.
 *
 * The count is checked here as well as by the foreign key, so a branch with
 * runs gets a sentence rather than a constraint violation. A branch with runs
 * is archived instead — see above.
 */
export async function deleteSnapshotAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");

  try {
    await requireSession();
    const snapshot = await prisma.snapshot.findUnique({
      where: { id },
      select: { workspaceId: true, _count: { select: { runs: true } } },
    });
    if (!snapshot) throw new AuthzError(404, "Snapshot not found.");

    await requireMember(snapshot.workspaceId, "EDITOR");
    if (snapshot._count.runs > 0) {
      throw new AuthzError(
        409,
        `This snapshot has ${snapshot._count.runs} run${
          snapshot._count.runs === 1 ? "" : "s"
        } filed under it. Archive it instead.`,
      );
    }

    await prisma.snapshot.delete({ where: { id } });
  } catch (error) {
    return { error: messageOf(error) };
  }

  revalidatePath("/dashboard/runs");
  // The dashboard shows the same log, so it goes stale with this page.
  revalidatePath("/dashboard");
  return {};
}

/**
 * The plaintext `key` rides back in the action state; see below. `url` comes
 * with it so the reveal panel can print a `pops auth login` command that
 * already names this host, rather than a bare key the reader has to work out
 * what to do with.
 */
export type ApiKeyState = FormState & { key?: string; prefix?: string; url?: string };

/**
 * Mint a workspace API key for the `pops` CLI and the MCP server.
 *
 * `KEY_ROLE` is the bar, matching `POST /api/workspaces/[id]/keys`: a key
 * carries its creator's authority, so issuing one needs exactly that authority
 * and no more. A viewer is refused even by posting the form directly.
 *
 * Deliberately not OWNER. Writes made with a key are attributed to its creator,
 * so an owner-only gate forced members to share one key and made the whole
 * team's history read as the owner's.
 *
 * The plaintext is returned in the state because `generateApiKey` keeps only a
 * sha256: this is the single moment it can be shown. For the same reason there
 * is deliberately no `revalidatePath` here — a re-render would clear the state
 * and take the key off the screen before it had been copied. Nothing on the
 * dashboard displays key data, so there is nothing to revalidate.
 */
export async function createApiKeyAction(
  _previous: ApiKeyState,
  formData: FormData,
): Promise<ApiKeyState> {
  const workspaceId = String(formData.get("workspaceId") ?? "");

  const parsed = createApiKeySchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Give the key a name." };
  }

  try {
    const { session } = await requireMember(workspaceId, KEY_ROLE);
    const { key, hashedKey, prefix } = generateApiKey();

    await prisma.apiKey.create({
      // The creator is recorded so requests made with this key have an author
      // to attribute writes to (see `requireAuthorId` in src/lib/api-auth.ts).
      data: {
        workspaceId,
        name: parsed.data.name,
        hashedKey,
        prefix,
        createdById: session.user.id,
      },
      select: { id: true },
    });

    // The Team page lists keys; show the new one there without a manual reload.
    revalidatePath("/dashboard/team");
    return { success: true, key, prefix, url: await appUrl() };
  } catch (error) {
    return { error: messageOf(error) };
  }
}

async function uniqueSlug(name: string): Promise<string> {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "workspace";

  for (let suffix = 0; ; suffix++) {
    const slug = suffix === 0 ? base : `${base}-${suffix}`;
    const taken = await prisma.workspace.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!taken) return slug;
  }
}
