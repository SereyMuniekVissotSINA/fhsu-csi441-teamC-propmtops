import type { Metadata } from "next";

import { authRedirect } from "@/lib/auth-redirect";
import { SESSION_IDLE_SECONDS, SESSION_MAX_SECONDS } from "@/lib/session-policy";
import { auth } from "@/auth";
import { BackendUnavailable } from "@/components/backend-unavailable";
import { configuredOAuthProviders } from "@/lib/auth-providers";
import { isAuthReady } from "@/lib/backend-status";
import { AuthShell } from "@/components/auth-shell";
import { action } from "@/lib/ui";

import { oauthSignInAction } from "./actions";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in | PromptOps",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  // Credentials sign-in reads the user table, so without a database this page
  // can only mislead. Say so instead of throwing.
  if (!(await isAuthReady())) return <BackendUnavailable what="Signing in" />;

  const { next, callbackUrl, reason } = await searchParams;
  const target = authRedirect(next ?? callbackUrl);

  // The form is always shown, even with a live session: signing in means
  // entering an email and password, not being waved through by a cookie.
  // Submitting replaces whatever session this browser already holds.
  const session = await auth();
  const expired = reason === "expired" && !session?.user;

  // Only providers with both halves of their credentials configured, so a
  // button can never lead to a broken OAuth round trip.
  const providers = configuredOAuthProviders();

  return (
    <AuthShell title="Sign in" subtitle="Enter the email and password of your PromptOps account.">
      {expired ? (
        <p role="status" className="mb-4 rounded-lg border border-amber-900/70 bg-amber-950/20 p-3 text-sm text-amber-200">
          Your session ended after {SESSION_IDLE_SECONDS / 60} minutes of inactivity (or{" "}
          {SESSION_MAX_SECONDS / 3600} hours after sign-in). Sign in again to continue.
        </p>
      ) : null}

      {session?.user?.email ? (
        <p className="mb-4 text-xs text-zinc-500">
          This browser is currently signed in as {session.user.email}. Signing in here
          replaces that session.
        </p>
      ) : null}

      <LoginForm next={target} />

      {providers.length > 0 ? (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-zinc-500">
            <span className="h-px flex-1 bg-zinc-800" />
            OR
            <span className="h-px flex-1 bg-zinc-800" />
          </div>

          <div className="space-y-3">
            {providers.map((provider) => (
              <form key={provider.id} action={oauthSignInAction}>
                <input type="hidden" name="provider" value={provider.id} />
                <input type="hidden" name="next" value={target} />
                <button className={`${action} w-full`} type="submit">
                  Continue with {provider.label}
                </button>
              </form>
            ))}
          </div>
        </>
      ) : null}
    </AuthShell>
  );
}
