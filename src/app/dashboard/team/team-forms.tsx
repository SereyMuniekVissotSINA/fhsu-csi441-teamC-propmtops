"use client";

import { useActionState, useState } from "react";

import { action, danger, field, primary } from "@/lib/ui";

import { addMemberAction, revokeKeyAction, updateMemberAction, type TeamFormState } from "./actions";

const ROLES = [
  ["VIEWER", "Viewer — read and compare"],
  ["EDITOR", "Editor — create and edit prompts"],
  ["OWNER", "Owner — also manage members and keys"],
] as const;

function Result({ state }: { state: TeamFormState }) {
  if (state.error) return <p role="alert" className="text-sm text-red-400">{state.error}</p>;
  if (state.success) return <p role="status" className="text-sm text-emerald-400">{state.success}</p>;
  return null;
}

export function AddMemberForm({ workspaceId }: { workspaceId: string }) {
  const [state, formAction, pending] = useActionState<TeamFormState, FormData>(addMemberAction, {});
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <div className="grid gap-3">
        <label className="block space-y-1.5">
          <span className="block text-sm text-zinc-300">Teammate’s email</span>
          <input className={field} name="email" type="email" required placeholder="teammate@example.com" autoComplete="off" />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm text-zinc-300">Role</span>
          <select className={field} name="role" defaultValue="EDITOR">
            {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <Result state={state} />
      <button className={primary} type="submit" disabled={pending}>{pending ? "Adding…" : "Add to team"}</button>
      <p className="text-xs text-zinc-500">They need a PromptOps account first. Once added, they see this workspace in their dashboard.</p>
    </form>
  );
}

export function MemberControls({
  workspaceId,
  userId,
  role,
  name,
  isSelf,
}: {
  workspaceId: string;
  userId: string;
  role: string;
  name: string;
  isSelf: boolean;
}) {
  const [state, formAction, pending] = useActionState<TeamFormState, FormData>(updateMemberAction, {});
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  return (
    <div className="flex flex-col gap-1 pl-12">
      <form action={formAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="userId" value={userId} />
        {confirmingRemove ? (
          <>
            <span className="text-xs text-zinc-400">{isSelf ? "Leave this workspace?" : `Remove ${name}?`}</span>
            <button className={danger} type="submit" name="role" value="REMOVE" disabled={pending}>
              {pending ? "Removing…" : isSelf ? "Yes, leave" : "Yes, remove"}
            </button>
            <button className={action} type="button" onClick={() => setConfirmingRemove(false)}>Cancel</button>
          </>
        ) : (
          <>
            <label className="sr-only" htmlFor={`role-${userId}`}>Role for {name}</label>
            <select id={`role-${userId}`} name="role" defaultValue={role} className={`${field} w-auto py-1.5`}>
              {ROLES.map(([value]) => <option key={value} value={value}>{value.charAt(0) + value.slice(1).toLowerCase()}</option>)}
            </select>
            <button className={action} type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
            <button className={danger} type="button" onClick={() => setConfirmingRemove(true)}>{isSelf ? "Leave" : "Remove"}</button>
          </>
        )}
      </form>
      <Result state={state} />
    </div>
  );
}

export function RevokeKeyButton({ workspaceId, keyId, name }: { workspaceId: string; keyId: string; name: string }) {
  const [state, formAction, pending] = useActionState<TeamFormState, FormData>(revokeKeyAction, {});
  const [confirming, setConfirming] = useState(false);
  if (state.success) return <span className="text-xs text-zinc-500">Revoked</span>;
  return (
    <form action={formAction} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="keyId" value={keyId} />
      {confirming ? (
        <>
          <span className="text-xs text-zinc-400">Apps using “{name}” stop working.</span>
          <button className={danger} type="submit" disabled={pending}>{pending ? "Revoking…" : "Yes, revoke"}</button>
          <button className={action} type="button" onClick={() => setConfirming(false)}>Cancel</button>
        </>
      ) : (
        <button className={danger} type="button" onClick={() => setConfirming(true)}>Revoke</button>
      )}
      <Result state={state} />
    </form>
  );
}
