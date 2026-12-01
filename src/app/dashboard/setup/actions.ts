"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { AuthzError, requireSession } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

// The setup walkthrough's two controls. Both only ever write
// `User.setupCompletedAt` on the signed-in user's own row — there is no id in
// the form, so there is nothing for a caller to point at someone else.

export type SetupFormState = { error?: string };

function messageOf(error: unknown) {
  if (error instanceof AuthzError) return error.message;
  console.error(error);
  return "Something went wrong. Please try again.";
}

/**
 * Stamp setup as done and go to the dashboard.
 *
 * Used by both "I'm done" and "Skip for now": the column records that this
 * account has *seen* the guide, not that it followed every step. Treating a
 * skip as incomplete would re-interrupt the next sign-in, which is exactly the
 * behaviour someone skipping is asking not to have.
 */
// Declared without parameters: neither the previous state nor the form body
// carries anything these need, and `useActionState` is happy to call a function
// that takes fewer arguments than it passes.
export async function completeSetupAction(): Promise<SetupFormState> {
  try {
    const session = await requireSession();
    await prisma.user.update({
      where: { id: session.user.id },
      data: { setupCompletedAt: new Date() },
    });
  } catch (error) {
    return { error: messageOf(error) };
  }

  // Outside the try: `redirect` signals itself by throwing.
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/setup");
  redirect("/dashboard");
}

/**
 * Clear the stamp, so `/dashboard` intercepts once again.
 *
 * Here so the first-run experience can be re-tested without editing the
 * database by hand — the guide is also a testing aid for this project, and
 * "log in as a new user" is otherwise a registration away.
 */
export async function restartSetupAction(): Promise<SetupFormState> {
  try {
    const session = await requireSession();
    await prisma.user.update({
      where: { id: session.user.id },
      data: { setupCompletedAt: null },
    });
  } catch (error) {
    return { error: messageOf(error) };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/setup");
  return {};
}
