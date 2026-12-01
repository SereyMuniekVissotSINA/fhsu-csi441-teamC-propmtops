"use client";

import { useActionState, useState } from "react";

import { action, danger, field } from "@/lib/ui";

import { deleteWorkspaceAction, type FormState } from "./actions";

/**
 * Delete the whole workspace.
 *
 * Two steps on purpose. The first click only opens the form; what actually
 * arms the button is typing the workspace's name, because the damage here is
 * unbounded in a way the prompt editor's confirm-click is not — it reaches
 * every member's prompts, history and runs at once.
 *
 * The counts are spelled out rather than summarised as "everything": a number
 * you recognise is what makes you stop, and it is also how you notice you are
 * looking at the wrong workspace.
 */
export function DeleteWorkspace({
  workspaceId,
  name,
  counts,
  isLastWorkspace,
}: {
  workspaceId: string;
  name: string;
  counts: { prompts: number; apiKeys: number; agentRuns: number; snapshots: number; members: number };
  isLastWorkspace: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    deleteWorkspaceAction,
    {},
  );
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");

  // Compared the same way the action compares it, so the button's state never
  // promises something the server then refuses.
  const matches = typed.trim() === name;

  const belongings = [
    [counts.prompts, "prompt"],
    [counts.agentRuns, "agent run"],
    [counts.snapshots, "snapshot"],
    [counts.apiKeys, "API key"],
    [counts.members, "member"],
  ] as const;

  if (!confirming) {
    return (
      <div>
        <button type="button" className={danger} onClick={() => setConfirming(true)}>
          Delete this workspace
        </button>
        {state.error ? (
          <p role="alert" className="mt-2 text-sm text-red-400">
            {state.error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="rounded-xl border border-red-900/70 bg-red-950/20 p-4">
      <input type="hidden" name="workspaceId" value={workspaceId} />

      <p className="text-sm text-zinc-200">
        Delete <span className="font-medium">{name}</span> and everything in it?
      </p>

      <ul className="mt-2 space-y-0.5 text-xs text-zinc-400">
        {belongings.map(([count, noun]) => (
          <li key={noun}>
            {count} {noun}
            {count === 1 ? "" : "s"}
          </li>
        ))}
      </ul>

      <p className="mt-2 text-xs text-zinc-400">
        Every saved version and generated-code commit goes with the prompts. Keys stop working
        immediately, and other members lose their access. This cannot be undone.
      </p>

      {isLastWorkspace ? (
        <p className="mt-2 text-xs text-amber-300">
          This is your only workspace. You will land on an empty dashboard and have to create a
          new one.
        </p>
      ) : null}

      <label className="mt-3 block space-y-1.5">
        <span className="block text-xs text-zinc-300">
          Type <span className="font-medium text-zinc-100">{name}</span> to confirm
        </span>
        <input
          className={field}
          name="confirm"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          // The name is the confirmation, so letting the browser finish it
          // would defeat the point of asking.
          autoCorrect="off"
          spellCheck={false}
          aria-label={`Type ${name} to confirm deletion`}
        />
      </label>

      <div className="mt-3 flex gap-2">
        <button type="submit" className={danger} disabled={pending || !matches}>
          {pending ? "Deleting…" : "Delete workspace"}
        </button>
        <button
          type="button"
          className={action}
          disabled={pending}
          onClick={() => {
            setConfirming(false);
            setTyped("");
          }}
        >
          Cancel
        </button>
      </div>

      {state.error ? (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}