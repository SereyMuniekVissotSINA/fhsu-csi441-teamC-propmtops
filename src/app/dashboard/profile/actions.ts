"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";

import { unstable_update } from "@/auth";
import { Prisma } from "@/generated/prisma/client";
import { AuthzError, requireSession } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { changePasswordSchema, updateProfileSchema } from "@/lib/validations";

export type ProfileFormState = {
  error?: string;
  success?: string;
  /** Field name → message, so each error can sit beside its input. */
  fieldErrors?: Record<string, string>;
};

function fieldErrorsOf(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

function failure(error: unknown): ProfileFormState {
  if (error instanceof AuthzError) return { error: error.message };
  console.error(error);
  return { error: "Something went wrong. Your profile was not changed." };
}

/**
 * Update the signed-in user's name and email.
 *
 * Changing the email of a password account asks for the current password:
 * the email is what signs you in, so a borrowed, unlocked browser must not be
 * enough to take the account over.
 */
export async function updateProfileAction(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  try {
    const session = await requireSession();
    const parsed = updateProfileSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      currentPassword: formData.get("currentPassword") ?? "",
    });
    if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error.issues) };
    const { name, email, currentPassword } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, name: true, passwordHash: true },
    });
    if (!user) throw new AuthzError(401, "Your account no longer exists. Sign in again.");

    const emailChanged = email !== user.email;
    if (!emailChanged && name === user.name) return { success: "Nothing to update." };

    if (emailChanged && user.passwordHash) {
      if (!currentPassword) {
        return { fieldErrors: { currentPassword: "Enter your current password to change your email" } };
      }
      if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
        return { fieldErrors: { currentPassword: "Current password is incorrect" } };
      }
    }

    try {
      await prisma.user.update({
        where: { id: session.user.id },
        // A changed address is no longer one a provider verified.
        data: { name, email, ...(emailChanged ? { emailVerified: null } : {}) },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return { fieldErrors: { email: "Another account already uses this email" } };
      }
      throw error;
    }

    // Re-sign the session so the header and later requests see the new values.
    await unstable_update({ user: { name, email } });
    revalidatePath("/dashboard", "layout");
    return { success: emailChanged ? "Profile updated. Use your new email next time you sign in." : "Profile updated." };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Change (or, for an account that only used GitHub/Google, set) the password.
 * The current password is always required when one exists.
 */
export async function changePasswordAction(
  _previous: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  try {
    const session = await requireSession();
    const parsed = changePasswordSchema.safeParse({
      currentPassword: formData.get("currentPassword") ?? "",
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });
    if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error.issues) };
    const { currentPassword, newPassword } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { passwordHash: true },
    });
    if (!user) throw new AuthzError(401, "Your account no longer exists. Sign in again.");

    if (user.passwordHash) {
      if (!currentPassword) {
        return { fieldErrors: { currentPassword: "Enter your current password" } };
      }
      if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
        return { fieldErrors: { currentPassword: "Current password is incorrect" } };
      }
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    });
    revalidatePath("/dashboard/profile");
    return { success: user.passwordHash ? "Password changed." : "Password set. You can now sign in with your email and password." };
  } catch (error) {
    return failure(error);
  }
}
