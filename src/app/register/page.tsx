import type { Metadata } from "next";

import { AuthShell } from "@/components/auth-shell";
import { BackendUnavailable } from "@/components/backend-unavailable";
import { authRedirect } from "@/lib/auth-redirect";
import { isAuthReady } from "@/lib/backend-status";

import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Create an account | PromptOps",
};

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const params = await searchParams;
  const target = authRedirect(params.next);
  // Pre-filled when sign-in sent the user here for an unregistered address.
  const email = typeof params.email === "string" ? params.email.slice(0, 254) : "";
  if (!(await isAuthReady()))
    return <BackendUnavailable what="Creating an account" />;

  return (
    <AuthShell title="Create your account" subtitle="You will get a personal workspace to start from.">
      <RegisterForm next={target} email={email} />
    </AuthShell>
  );
}
