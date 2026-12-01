import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

import { panel } from "@/lib/ui";

// Shared frame for the sign-in and register pages: a soft emerald glow and a
// faint grid behind the card, and — on wide screens — a preview of what the
// product does beside the form, so the page is not an empty black void.
//
// Purely presentational and server-rendered; the forms stay in their pages.

const highlights = [
  ["Every save is a version", "History is append-only, so nothing you wrote is ever overwritten."],
  ["Compare before you ship", "See exactly which lines changed between any two versions."],
  ["Measure what it costs", "Token usage, latency, and estimated cost per prompt version."],
] as const;

function Background() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Glow: one strong light top-left, a weaker one bottom-right. */}
      <div className="absolute -top-40 -left-40 h-[36rem] w-[36rem] rounded-full bg-emerald-500/20 blur-[120px]" />
      <div className="absolute -right-32 -bottom-48 h-[30rem] w-[30rem] rounded-full bg-teal-400/10 blur-[120px]" />
      {/* Grid, faded out toward the edges so it never competes with the form. */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)]" />
    </div>
  );
}

/** A miniature, static version-history card — illustration only. */
function HistoryPreview() {
  return (
    <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950/80 p-5 shadow-2xl shadow-emerald-950/40 backdrop-blur">
      <div className="mb-4 flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
        <span className="ml-2 text-xs text-zinc-500">Support assistant · History</span>
      </div>
      <ol className="space-y-3 text-sm">
        {[
          ["v3", "Follow the refund policy", "current"],
          ["v2", "Shorter replies", ""],
          ["v1", "Initial version", ""],
        ].map(([version, note, tag]) => (
          <li key={version} className="flex items-center gap-3 border-l-2 border-zinc-800 pl-3">
            <span className="font-mono text-xs text-emerald-400">{version}</span>
            <span className="text-zinc-300">{note}</span>
            {tag ? <span className="ml-auto rounded bg-emerald-500/15 px-2 py-0.5 text-[0.7rem] text-emerald-300">{tag}</span> : null}
          </li>
        ))}
      </ol>
      <pre className="mt-4 overflow-hidden rounded-lg border border-zinc-800 bg-black/50 p-3 font-mono text-[0.72rem] leading-5">
        <span className="block text-zinc-500">  You are a support assistant for {"{{company}}"}.</span>
        <span className="block bg-red-950/50 text-red-300">− Provide detailed answers.</span>
        <span className="block bg-emerald-950/50 text-emerald-300">+ Provide concise answers.</span>
        <span className="block bg-emerald-950/50 text-emerald-300">+ Follow the refund policy.</span>
      </pre>
    </div>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-zinc-950 text-white">
      <div className="absolute top-5 right-5 z-20">
        <ThemeToggle />
      </div>
      <Background />

      <div className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-6 py-12 lg:grid-cols-[1fr_minmax(0,26rem)] lg:gap-16">
        {/* Showcase: hidden on small screens, where the form is the page. */}
        <section aria-label="About PromptOps" className="hidden lg:block">
          <Link href="/" className="mb-10 inline-flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 font-mono text-sm font-bold text-black">&gt;_</span>
            <span className="text-xl font-semibold tracking-tight">PromptOps</span>
          </Link>
          <h2 className="max-w-lg text-4xl leading-tight font-semibold tracking-tight">
            Version control for your <span className="text-emerald-400">AI prompts.</span>
          </h2>
          <ul className="mt-8 max-w-lg space-y-4">
            {highlights.map(([heading, body]) => (
              <li key={heading} className="flex gap-3">
                <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <span>
                  <span className="block font-medium text-zinc-100">{heading}</span>
                  <span className="text-sm text-zinc-400">{body}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-10">
            <HistoryPreview />
          </div>
        </section>

        <div className="mx-auto w-full max-w-sm lg:max-w-none">
          <Link href="/" className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-mono text-sm font-bold text-black">&gt;_</span>
            <span className="text-lg font-semibold tracking-tight">PromptOps</span>
          </Link>

          <div className={`${panel} border-zinc-800/80 bg-zinc-950/85 shadow-2xl shadow-black/60 backdrop-blur`}>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="mt-1 mb-6 text-sm text-zinc-400">{subtitle}</p>
            {children}
          </div>

          <p className="mt-6 text-center text-xs text-zinc-500">
            <Link href="/" className="hover:text-zinc-300">← Back to the home page</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
