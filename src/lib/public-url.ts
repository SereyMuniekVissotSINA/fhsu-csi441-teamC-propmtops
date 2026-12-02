// The deployed app's address, for the commands the setup guides print.
//
// The guides are for people using the hosted app, so every command names the
// deployment — never the address the page happens to be served from. Read on
// a laptop running `bun run dev`, the guide still tells a user what to type for
// the real site, rather than handing them `http://localhost:3000`.
//
// `PROMPTOPS_PUBLIC_URL` overrides it (say, for a new domain) without a code
// change.

export const DEPLOYED_URL = "https://fhsu-csi441-team-c-propmtops-2822.vercel.app";

export function publicAppUrl(): string {
  const configured = process.env.PROMPTOPS_PUBLIC_URL?.trim();
  return (configured || DEPLOYED_URL).replace(/\/+$/, "");
}
