"use server";

import { AuthError } from "next-auth";

import { authRedirect } from "@/lib/auth-redirect";
import { signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validations";

export type LoginState = {
  error?: string;
  /** Echoed back so the form keeps what was typed after a failed attempt. */
  email?: string;
  /** No account uses this email: the form points the user to Register. */
  needsRegister?: boolean;
};

// Server Action rather than a client-side fetch, per the Next 16 authentication
// guide: credentials never leave the server boundary.
export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const typedEmail = String(formData.get("email") ?? "").trim();
  const parsed = loginSchema.safeParse({
    email: typedEmail,
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error: "Enter a valid email and a password of at least 8 characters.",
      email: typedEmail,
    };
  }

  const next = authRedirect(formData.get("next"));

  // Signing in requires an existing account. Saying so does reveal whether an
  // address is registered — a deliberate product choice so a newcomer is sent
  // to Register instead of being told their password is wrong.
  const account = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { passwordHash: true },
  });
  if (!account) {
    return {
      error: "No account uses this email yet. Register first, then sign in.",
      email: parsed.data.email,
      needsRegister: true,
    };
  }
  if (!account.passwordHash) {
    return {
      error: "This account signs in with GitHub or Google. Use that button below.",
      email: parsed.data.email,
    };
  }

  try {
    // `redirectTo` makes NextAuth throw a redirect on success, which Next
    // handles — so anything past this line only runs when sign-in failed.
    await signIn("credentials", { ...parsed.data, redirectTo: next });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Incorrect password. Try again.", email: parsed.data.email };
    }
    // A redirect is signalled by a thrown control-flow error; let it through.
    throw error;
  }
}

export async function oauthSignInAction(formData: FormData) {
  const provider = String(formData.get("provider"));
  const next = authRedirect(formData.get("next"));
  await signIn(provider, { redirectTo: next });
}
