"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { AuthzError, requireMember, wouldOrphanWorkspace } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { KEY_ROLE, ownKeysOnly } from "@/lib/roles";
import { memberSchema, updateMemberSchema } from "@/lib/validations";

// Team management from the browser, mirroring the rules of
// `/api/workspaces/[id]/members` and `/api/workspaces/[id]/keys`. Every action
// re-checks the role on the server; hidden buttons are not a security boundary.
//
// Membership changes are owner-only. Keys are not: they are per-person, so any
// member who can write may hold one of their own — see `canMintKey`.

export type TeamFormState = { error?: string; success?: string };

function failure(error: unknown): TeamFormState {
  if (error instanceof AuthzError) return { error: error.message };
  console.error(error);
  return { error: "Something went wrong. Nothing was changed." };
}

function refresh() {
  revalidatePath("/dashboard/team");
  revalidatePath("/dashboard");
}

/** Add a registered user to the workspace, or change the role they already have. */
export async function addMemberAction(_previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const parsed = memberSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    role: formData.get("role"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the email and role." };

  try {
    await requireMember(workspaceId, "OWNER");
    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, name: true },
    });
    // Same rule as sign-in: a teammate must register before they can be added.
    if (!user) {
      return { error: "No account uses this email. Ask them to register first, then add them." };
    }

    const existing = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: user.id, workspaceId } },
      select: { role: true },
    });
    if (existing) {
      return { error: `${user.name ?? parsed.data.email} is already a member (${existing.role.toLowerCase()}). Change their role in the list.` };
    }

    await prisma.membership.create({ data: { userId: user.id, workspaceId, role: parsed.data.role } });
    refresh();
    return { success: `${user.name ?? parsed.data.email} added as ${parsed.data.role.toLowerCase()}.` };
  } catch (error) {
    return failure(error);
  }
}

/** Change a member's role, or remove them (role "REMOVE"). Never orphans the workspace. */
export async function updateMemberAction(_previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const rawRole = String(formData.get("role") ?? "");
  const parsed = updateMemberSchema.safeParse({
    userId: formData.get("userId"),
    role: rawRole === "REMOVE" ? null : rawRole,
  });
  if (!parsed.success) return { error: "Choose a valid role." };
  const { userId, role } = parsed.data;

  let leftWorkspace = false;
  try {
    const { session } = await requireMember(workspaceId, "OWNER");
    const members = await prisma.membership.findMany({
      where: { workspaceId },
      select: { userId: true, role: true },
    });
    if (!members.some((member) => member.userId === userId)) {
      throw new AuthzError(404, "That person is not a member of this workspace.");
    }
    if (wouldOrphanWorkspace(members, userId, role)) {
      throw new AuthzError(403, "Make someone else an owner before removing or demoting the last owner.");
    }

    if (role === null) {
      await prisma.membership.delete({ where: { userId_workspaceId: { userId, workspaceId } } });
      leftWorkspace = userId === session.user.id;
    } else {
      await prisma.membership.update({ where: { userId_workspaceId: { userId, workspaceId } }, data: { role } });
    }
    refresh();
  } catch (error) {
    return failure(error);
  }

  // Removing yourself means this page is no longer yours to see.
  if (leftWorkspace) redirect("/dashboard");
  return { success: role === null ? "Member removed." : `Role changed to ${role.toLowerCase()}.` };
}

/** Revoke a workspace API key. Apps and CLIs using it stop working immediately. */
export async function revokeKeyAction(_previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const keyId = String(formData.get("keyId") ?? "");
  try {
    // Anyone who can hold a key can retire their own; owners can retire
    // anyone's, since somebody has to revoke the key of a member who left.
    // Ownership rides in the `where`, so revoking someone else's key matches no
    // row and reports "not found" rather than confirming it exists.
    const { session, role } = await requireMember(workspaceId, KEY_ROLE);
    const { count } = await prisma.apiKey.updateMany({
      where: {
        id: keyId,
        workspaceId,
        revokedAt: null,
        ...ownKeysOnly(role, session.user.id),
      },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw new AuthzError(404, "Key not found or already revoked.");
    refresh();
    return { success: "Key revoked." };
  } catch (error) {
    return failure(error);
  }
}
