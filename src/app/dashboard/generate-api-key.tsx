"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";

import { action, field, primary } from "@/lib/ui";

import { createApiKeyAction, type ApiKeyState } from "./actions";

/**
 * Mint a workspace API key for the `pops` CLI and the MCP server, replacing the
 * terminal-only `pops keys create` for the common case.
 *
 * Rendered only for OWNER. The server action checks the role again regardless —
 * a hidden button is not an authorization boundary.
 *
 * Listing and revoking stay in the CLI for now; this is the one step that could
 * not be done from the browser at all.
 */
export function GenerateApiKey({ workspaceId }: { workspaceId: string }) {
  const [state, formAction, pending] = useActionState<ApiKeyState, FormData>(
    createApiKeyAction,
    {},
  );

  // What has been dismissed, rather than what is shown: the key lives in the
  // action state, so deriving from it means no re-render can blank it out from
  // under someone mid-copy. Comparing by value also means the next key minted
  // reveals itself, having never been dismissed.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const revealed = state.key && state.key !== dismissed ? state.key : null;

  if (revealed) {
    return <Revealed value={revealed} onDismiss={() => setDismissed(revealed)} />;
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="workspaceId" value={workspaceId} />

      <input
        className={field}
        name="name"
        required
        maxLength={60}
        placeholder="What is this key for? e.g. my laptop"
        aria-label="API key name"
      />

      {state.error ? (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      ) : null}

      <button className={primary} type="submit" disabled={pending}>
        <KeyRound size={14} aria-hidden="true" />
        {pending ? "Generating…" : "Generate API key"}
      </button>

      <p className="text-xs text-zinc-500">
        Shown once when it is created and never again.
      </p>
    </form>
  );
}

export function Revealed({
  value,
  onDismiss,
  title = "Your new API key",
  children,
}: {
  value: string;
  onDismiss: () => void;
  title?: string;
  /** Extra actions shown beside Copy/Done (e.g. links after creating a workspace). */
  children?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      // Absent on a non-secure origin, and it rejects when the document is not
      // focused — either way the key stays selectable below, so a failed copy
      // is not a dead end.
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/20 p-4">
      <p className="text-sm text-zinc-200">{title}</p>
      <p className="mt-1 text-xs text-zinc-400">
        Copy it now — it is stored hashed, so this is the only time it can be shown.
      </p>

      <code className="mt-3 block rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs break-all text-emerald-300 select-all">
        {value}
      </code>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={action} onClick={copy}>
          {copied ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" className={action} onClick={onDismiss}>
          Done
        </button>
        {children}
      </div>

      <p aria-live="polite" className="sr-only">
        {copied ? "API key copied to the clipboard." : ""}
      </p>
    </div>
  );
}
