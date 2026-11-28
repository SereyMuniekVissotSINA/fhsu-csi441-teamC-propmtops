import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireSessionPage } from "@/lib/authz";
import { initialsOf } from "@/lib/initials";
import { prisma } from "@/lib/prisma";
import { SESSION_IDLE_SECONDS, SESSION_MAX_SECONDS } from "@/lib/session-policy";
import { panel } from "@/lib/ui";

import { PasswordForm, ProfileForm } from "./profile-forms";

export const metadata: Metadata = {
  title: "Your profile | PromptOps",
};

const roleLabel = { OWNER: "Owner", EDITOR: "Editor", VIEWER: "Viewer" } as const;

export default async function ProfilePage() {
  const session = await requireSessionPage("/dashboard/profile");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      email: true,
      image: true,
      createdAt: true,
      passwordHash: true,
      accounts: { select: { provider: true } },
      memberships: {
        orderBy: { createdAt: "asc" },
        select: { role: true, workspace: { select: { name: true, slug: true } } },
      },
      _count: { select: { promptVersions: true } },
    },
  });
  if (!user) notFound();

  const hasPassword = Boolean(user.passwordHash);
  const methods = [
    ...(hasPassword ? ["Email and password"] : []),
    ...user.accounts.map((account) => account.provider === "github" ? "GitHub" : account.provider === "google" ? "Google" : account.provider),
  ];

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <nav className="text-sm text-zinc-500">
        <Link className="hover:text-white" href="/dashboard">← Dashboard</Link>
      </nav>

      <section className={`${panel} flex flex-wrap items-center gap-5`} aria-label="Account summary">
        <div aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xl font-semibold text-black">
          {initialsOf(user.name, user.email)}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold break-words">{user.name ?? "Unnamed user"}</h1>
          <p className="break-all text-sm text-zinc-400">{user.email}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-zinc-500">Member since</dt><dd>{user.createdAt.toISOString().slice(0, 10)}</dd></div>
          <div><dt className="text-xs text-zinc-500">Versions saved</dt><dd>{user._count.promptVersions}</dd></div>
          <div><dt className="text-xs text-zinc-500">Sign-in methods</dt><dd>{methods.join(", ") || "None"}</dd></div>
        </dl>
      </section>

      <section className={panel} aria-labelledby="workspaces-heading">
        <h2 id="workspaces-heading" className="text-lg font-medium">Workspaces</h2>
        {user.memberships.length ? (
          <ul className="mt-3 divide-y divide-zinc-800">
            {user.memberships.map((membership) => (
              <li key={membership.workspace.slug} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link className="hover:text-emerald-400" href={`/dashboard?workspace=${membership.workspace.slug}`}>
                  {membership.workspace.name}
                </Link>
                <span className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300">{roleLabel[membership.role]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-zinc-400">You are not a member of any workspace yet.</p>
        )}
      </section>

      <div className="grid items-start gap-6 md:grid-cols-2">
        <ProfileForm name={user.name ?? ""} email={user.email} hasPassword={hasPassword} />
        <PasswordForm hasPassword={hasPassword} />
      </div>

      <p className="text-xs text-zinc-500">
        For your security, you are signed out after {SESSION_IDLE_SECONDS / 60} minutes without activity,
        and {SESSION_MAX_SECONDS / 3600} hours after signing in.
      </p>
    </main>
  );
}
