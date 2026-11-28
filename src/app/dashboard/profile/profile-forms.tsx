"use client";

import { useActionState, useState } from "react";

import { field, panel, primary } from "@/lib/ui";

import {
  changePasswordAction,
  updateProfileAction,
  type ProfileFormState,
} from "./actions";

function FieldError({ state, name }: { state: ProfileFormState; name: string }) {
  const message = state.fieldErrors?.[name];
  return message ? (
    <p id={`${name}-error`} className="text-xs text-red-400">
      {message}
    </p>
  ) : null;
}

function Result({ state }: { state: ProfileFormState }) {
  if (state.error) return <p role="alert" className="text-sm text-red-400">{state.error}</p>;
  if (state.success) return <p role="status" className="text-sm text-emerald-400">{state.success}</p>;
  return null;
}

export function ProfileForm({
  name,
  email,
  hasPassword,
}: {
  name: string;
  email: string;
  hasPassword: boolean;
}) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    updateProfileAction,
    {},
  );
  // Only ask for the password once the email field actually differs.
  const [emailDraft, setEmailDraft] = useState(email);
  const emailChanging = hasPassword && emailDraft.trim() !== email;

  return (
    <form action={formAction} className={`${panel} space-y-4`} aria-labelledby="profile-info-heading">
      <div>
        <h2 id="profile-info-heading" className="text-lg font-medium">Profile information</h2>
        <p className="mt-1 text-sm text-zinc-400">Your name appears on the versions you save. Your email is how you sign in.</p>
      </div>

      <div className="space-y-1.5">
        <label className="text-sm text-zinc-300" htmlFor="profile-name">Name</label>
        <input id="profile-name" className={field} name="name" defaultValue={name} required
          minLength={2} maxLength={80} autoComplete="name"
          aria-describedby={state.fieldErrors?.name ? "name-error" : undefined} />
        <FieldError state={state} name="name" />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm text-zinc-300" htmlFor="profile-email">Email</label>
        <input id="profile-email" className={field} name="email" type="email" required
          value={emailDraft} onChange={(event) => setEmailDraft(event.target.value)} autoComplete="email"
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined} />
        <FieldError state={state} name="email" />
      </div>

      {emailChanging ? (
        <div className="space-y-1.5">
          <label className="text-sm text-zinc-300" htmlFor="profile-current-password">
            Current password <span className="text-zinc-500">(required to change your email)</span>
          </label>
          <input id="profile-current-password" className={field} name="currentPassword" type="password"
            autoComplete="current-password" required
            aria-describedby={state.fieldErrors?.currentPassword ? "currentPassword-error" : undefined} />
          <FieldError state={state} name="currentPassword" />
        </div>
      ) : null}

      <Result state={state} />

      <button className={primary} type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    changePasswordAction,
    {},
  );

  return (
    <form action={formAction} className={`${panel} space-y-4`} aria-labelledby="password-heading">
      <div>
        <h2 id="password-heading" className="text-lg font-medium">{hasPassword ? "Change password" : "Set a password"}</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {hasPassword
            ? "Use at least 8 characters. Your current session stays signed in."
            : "Your account signs in with GitHub or Google. Add a password to also sign in with your email."}
        </p>
      </div>

      {hasPassword ? (
        <div className="space-y-1.5">
          <label className="text-sm text-zinc-300" htmlFor="current-password">Current password</label>
          <input id="current-password" className={field} name="currentPassword" type="password"
            autoComplete="current-password" required
            aria-describedby={state.fieldErrors?.currentPassword ? "currentPassword-error" : undefined} />
          <FieldError state={state} name="currentPassword" />
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label className="text-sm text-zinc-300" htmlFor="new-password">New password</label>
        <input id="new-password" className={field} name="newPassword" type="password"
          autoComplete="new-password" required minLength={8} maxLength={72}
          aria-describedby={state.fieldErrors?.newPassword ? "newPassword-error" : undefined} />
        <FieldError state={state} name="newPassword" />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm text-zinc-300" htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" className={field} name="confirmPassword" type="password"
          autoComplete="new-password" required minLength={8} maxLength={72}
          aria-describedby={state.fieldErrors?.confirmPassword ? "confirmPassword-error" : undefined} />
        <FieldError state={state} name="confirmPassword" />
      </div>

      <Result state={state} />

      <button className={primary} type="submit" disabled={pending}>
        {pending ? "Saving…" : hasPassword ? "Change password" : "Set password"}
      </button>
    </form>
  );
}
