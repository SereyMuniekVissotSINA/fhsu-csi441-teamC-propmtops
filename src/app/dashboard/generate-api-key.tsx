"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, Laptop } from "lucide-react";

import { action, field, primary } from "@/lib/ui";

import {
  connectThisMachineAction,
  createApiKeyAction,
  type ApiKeyState,
  type ConnectMachineState,
} from "./actions";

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
    return (
      <Revealed
        value={revealed}
        appUrl={state.url}
        onDismiss={() => setDismissed(revealed)}
      />
    );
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

/**
 * Mint a key and hand it to the CLI directly, with nothing copied or pasted.
 *
 * Offered only in development, and the action refuses outside it regardless:
 * this works because the server and the terminal are the same machine, which
 * stops being true the moment the app is deployed.
 */
export function ConnectThisMachine({
  workspaceId,
  isDevelopment,
}: {
  workspaceId: string;
  isDevelopment: boolean;
}) {
  const [state, formAction, pending] = useActionState<ConnectMachineState, FormData>(
    connectThisMachineAction,
    {},
  );

  if (!isDevelopment) return null;

  if (state.success) {
    return (
      <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/20 p-4">
        <p className="text-sm text-emerald-300">Your terminal is connected.</p>
        <p className="mt-1 text-xs text-zinc-400">
          Key <span className="font-mono">{state.masked}</span> was written to{" "}
          <span className="font-mono break-all">{state.path}</span>. Run{" "}
          <span className="font-mono">pops whoami</span> to confirm.
        </p>
        {state.replaced ? (
          <p className="mt-2 text-xs text-amber-300">
            This replaced <span className="font-mono">{state.replaced}</span>, so the CLI now
            acts in <span className="font-mono">{state.workspaceSlug}</span> rather than
            wherever it pointed before.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="workspaceId" value={workspaceId} />

      {state.error ? (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      ) : null}

      <button className={action} type="submit" disabled={pending}>
        <Laptop size={14} aria-hidden="true" />
        {pending ? "Connecting…" : "Connect this machine"}
      </button>

      <p className="text-xs text-zinc-500">
        Writes a new key straight into <span className="font-mono">~/.config/promptops</span>,
        so the CLI is ready with nothing to paste. Replaces the key your terminal uses now.
      </p>
    </form>
  );
}

export function Revealed({
  value,
  onDismiss,
  appUrl,
  title = "Your new API key",
  children,
}: {
  value: string;
  onDismiss: () => void;
  /** This app's own address, so the command below names the right host. */
  appUrl?: string;
  title?: string;
  /** Extra actions shown beside Copy/Done (e.g. links after creating a workspace). */
  children?: React.ReactNode;
}) {
  const [copied, setCopied] = useState<"key" | "command" | null>(null);

  // The step people actually miss is not copying the key — it is knowing what
  // to do with it. `auth login --key` stores the key and the URL together, so
  // one paste leaves the CLI pointed here rather than at whatever it held
  // before.
  const command = `pops auth login --key ${value}${appUrl ? ` --url ${appUrl}` : ""}`;

  async function copy(what: "key" | "command") {
    try {
      // Absent on a non-secure origin, and it rejects when the document is not
      // focused — either way both values stay selectable, so a failed copy is
      // not a dead end.
      await navigator.clipboard.writeText(what === "key" ? value : command);
      setCopied(what);
    } catch {
      setCopied(null);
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

      {/* The command, not just the key: this is the thing to paste. */}
      <p className="mt-4 text-xs text-zinc-400">Paste this into a terminal:</p>
      <code className="mt-1.5 block rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs break-all text-zinc-300 select-all">
        {command}
      </code>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => copy("command")}>
          {copied === "command" ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {copied === "command" ? "Copied" : "Copy command"}
        </button>
        <button type="button" className={action} onClick={() => copy("key")}>
          {copied === "key" ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {copied === "key" ? "Copied" : "Copy key only"}
        </button>
        <button type="button" className={action} onClick={onDismiss}>
          Done
        </button>
        {children}
      </div>

      <p aria-live="polite" className="sr-only">
        {copied === "command"
          ? "Sign-in command copied to the clipboard."
          : copied === "key"
            ? "API key copied to the clipboard."
            : ""}
      </p>
    </div>
  );
}
