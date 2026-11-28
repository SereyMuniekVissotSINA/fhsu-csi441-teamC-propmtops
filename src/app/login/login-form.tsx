"use client";

import Link from "next/link";
import { useActionState } from "react";

import { field, primary } from "@/lib/ui";

import { loginAction, type LoginState } from "./actions";

function registerHref(next: string, email?: string) {
  const params = new URLSearchParams({ next });
  if (email) params.set("email", email);
  return `/register?${params}`;
}

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />

      <div className="space-y-1.5">
        <label className="text-sm text-zinc-300" htmlFor="email">
          Email
        </label>
        <input
          className={field}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          // React resets a form after its action runs; this keeps the address
          // the user typed instead of clearing it on a failed attempt.
          defaultValue={state.email ?? ""}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm text-zinc-300" htmlFor="password">
          Password
        </label>
        <input
          className={field}
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
        />
      </div>

      {state.error ? (
        <div role="alert" className="space-y-3 rounded-lg border border-red-900/70 bg-red-950/20 p-3">
          <p className="text-sm text-red-300">{state.error}</p>
          {state.needsRegister ? (
            <Link
              className={`${primary} block w-full text-center`}
              href={registerHref(next, state.email)}
            >
              Register with this email
            </Link>
          ) : null}
        </div>
      ) : null}

      <button className={`${primary} w-full`} type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-sm text-zinc-400">
        No account?{" "}
        <Link className="text-emerald-400 hover:underline" href={registerHref(next)}>
          Register first
        </Link>
      </p>
    </form>
  );
}
