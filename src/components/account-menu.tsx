"use client";

import Link from "next/link";
import { useRef } from "react";
import { LogOut, UserRound } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initialsOf } from "@/lib/initials";

/**
 * The signed-in user's avatar in the dashboard header, opening a menu with
 * their identity, the profile page, and sign-out.
 *
 * Sign-out stays a real form posting the server action (so it works the same
 * as the old header button); the menu item just submits it.
 */
export function AccountMenu({
  name,
  email,
  signOutAction,
}: {
  name: string | null;
  email: string | null;
  signOutAction: () => Promise<void>;
}) {
  const signOutForm = useRef<HTMLFormElement>(null);
  const initials = initialsOf(name, email);

  return (
    <>
      <form ref={signOutForm} action={signOutAction} className="hidden" />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account menu for ${name ?? email ?? "your account"}`}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 text-sm font-semibold text-black outline-none transition hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          {initials}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-xl shadow-black/60">
          <DropdownMenuLabel className="font-normal">
            <p className="truncate text-sm font-medium">{name ?? "Signed in"}</p>
            {email ? <p className="truncate text-xs text-zinc-400">{email}</p> : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="bg-zinc-800" />
          <DropdownMenuItem asChild className="cursor-pointer focus:bg-zinc-800 focus:text-white">
            <Link href="/dashboard/profile">
              <UserRound aria-hidden="true" />
              Profile and password
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator className="bg-zinc-800" />
          <DropdownMenuItem
            className="cursor-pointer text-red-300 focus:bg-red-950/40 focus:text-red-200"
            onSelect={() => signOutForm.current?.requestSubmit()}
          >
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
