"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { action, field, primary } from "@/lib/ui";

import {
  createPersonalWorkspaceAction,
  createWorkspaceAction,
  type FormState,
  type WorkspaceCreatedState,
} from "./actions";
import { Revealed } from "./generate-api-key";

/**
 * Create a team workspace. Its first API key (the team key) is minted with it
 * and revealed here exactly once, with links into the new workspace.
 */
export function NewWorkspaceForm() {
  const [state, formAction, pending] = useActionState<WorkspaceCreatedState, FormData>(
    createWorkspaceAction,
    {},
  );
  const [dismissed, setDismissed] = useState<string | null>(null);

  if (state.key && state.key !== dismissed && state.slug) {
    const key = state.key;
    return (
      <div className="space-y-3">
        <p role="status" className="text-sm text-emerald-400">
          Workspace “{state.name}” created. Its team key is ready.
        </p>
        <Revealed value={key} onDismiss={() => setDismissed(key)} appUrl={state.url} title="Team key">
          <Link className={action} href={`/dashboard?workspace=${state.slug}`}>
            Open workspace
          </Link>
          <Link className={primary} href={`/dashboard/team?workspace=${state.slug}`}>
            Invite your team
          </Link>
        </Revealed>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-2 sm:flex-row">
      <input
        className={field}
        name="name"
        required
        maxLength={60}
        placeholder="New workspace name"
        aria-label="New workspace name"
      />
      <button className={primary} type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-red-400 sm:self-center">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Create a personal workspace. Success redirects to it, so there is no
 * success state to render here — only errors come back.
 */
export function NewPersonalWorkspaceForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    createPersonalWorkspaceAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-2 sm:flex-row">
      <input
        className={field}
        name="name"
        required
        maxLength={60}
        placeholder="New personal workspace name"
        aria-label="New personal workspace name"
      />
      <button className={primary} type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-red-400 sm:self-center">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
