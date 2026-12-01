import Link from "next/link";

import { ThemeToggle } from "@/components/theme-toggle";

const features = [
  {
    title: "Auth & Workspaces",
    description:
      "Sign in, switch team workspaces, and explore owner, editor, and viewer permissions.",
    icon: "◉",
    href: "/dashboard",
    cta: "Open your workspace",
  },
  {
    title: "Version Control",
    description:
      "Every save becomes an immutable version with its author and note. Compare any two versions line by line.",
    icon: "⌘",
    href: "/dashboard/explorer",
    cta: "Browse the library",
  },
  {
    title: "Prompt CMS",
    description:
      "Full CRUD with dynamic {{variables}} and per-prompt model targeting.",
    icon: "</>",
  },
  {
    title: "Proxy API",
    description:
      "Send prompt_id and variables. We inject, call the LLM, log usage, and return the result.",
    icon: "ϟ",
  },
  {
    title: "Token Analytics",
    description:
      "Track token consumption, API calls, latency, and estimated cost per prompt.",
    icon: "▥",
  },
  {
    title: "RESTful API",
    description:
      "Clean JSON responses with consistent error handling and authentication.",
    icon: ">_",
  },
];

const steps = [
  {
    title: "Create your workspace",
    description: "Register and you get a personal workspace. Invite teammates as owners, editors, or viewers.",
  },
  {
    title: "Write and version prompts",
    description: "Use {{variables}} for the parts that change. Every save is a new version with its author and note.",
  },
  {
    title: "Compare before you ship",
    description: "Open History to see who changed what, and compare any two versions line by line.",
  },
  {
    title: "Measure tokens and cost",
    description: "Your app reports usage per version, so you can see which wording is cheaper and faster.",
  },
];

/** A static, illustrative history + diff card: shows the product, not a screenshot of data. */
function VersionPreview() {
  return (
    <div className="rounded-[7px] border border-zinc-800 bg-zinc-900 p-5 shadow-2xl shadow-emerald-950/30">
      <div className="mb-4 flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
        <span className="ml-2 text-[0.8rem] text-zinc-500">Support assistant · History (3)</span>
      </div>
      <ol className="space-y-3 text-[0.9rem]">
        {[
          ["v3", "Follow the refund policy", "Sina · Nov 5", true],
          ["v2", "Shorter replies", "Keng · Oct 22", false],
          ["v1", "Initial version", "Sina · Oct 15", false],
        ].map(([version, note, meta, current]) => (
          <li key={String(version)} className="border-l-2 border-zinc-800 pl-3">
            <div className="flex items-center gap-2">
              <span className="font-system-mono text-[0.8rem] text-emerald-400">{version}</span>
              {current ? <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[0.7rem] text-emerald-300">current</span> : null}
            </div>
            <p className="text-zinc-200">{note}</p>
            <p className="text-[0.78rem] text-zinc-500">{meta}</p>
          </li>
        ))}
      </ol>
      <p className="mt-5 mb-2 text-[0.78rem] text-zinc-500">v2 → v3 · content changed</p>
      <pre className="font-system-mono overflow-hidden rounded-[5px] border border-zinc-800 bg-black/50 p-3 text-[0.78rem] leading-6">
        <span className="block text-zinc-500">  Provide concise answers.</span>
        <span className="block bg-emerald-950/50 text-emerald-300">+ Follow the refund policy.</span>
        <span className="block bg-emerald-950/50 text-emerald-300">+ Ask one follow-up if unsure.</span>
      </pre>
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-zinc-800 pt-4 text-[0.78rem]">
        <div><dt className="text-zinc-500">Avg tokens</dt><dd className="text-zinc-200">600 <span className="text-emerald-400">−25%</span></dd></div>
        <div><dt className="text-zinc-500">Latency</dt><dd className="text-zinc-200">1.0 s</dd></div>
        <div><dt className="text-zinc-500">Est. cost</dt><dd className="text-zinc-200">$0.003</dd></div>
      </dl>
      <p className="mt-3 text-[0.72rem] text-zinc-600">Illustration with sample data.</p>
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-8 border-t border-zinc-800/70 py-[3.8rem]">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-6 lg:grid-cols-[1fr_26rem] lg:items-start">
        <div>
          <SectionHeading>How it works.</SectionHeading>
          <p className="mt-5 max-w-[640px] text-[1.075rem] leading-[1.7] text-zinc-400">
            From a first draft to a prompt your team trusts, in four steps.
          </p>

          <ol className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="font-system-mono flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-700/70 bg-emerald-500/10 text-[0.85rem] text-emerald-400">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-[1.075rem] font-[650] tracking-[-0.02em] text-zinc-100">{step.title}</h3>
                  <p className="mt-2 text-[0.95rem] leading-[1.65] text-zinc-400">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>

          {/* The editor setup is for account holders, so this only points to it. */}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[7px] border border-zinc-800 bg-zinc-950/60 p-5">
            <div>
              <p className="font-[650] text-zinc-100">Use your prompts from VS Code or Copilot Chat</p>
              <p className="mt-1 text-[0.9rem] text-zinc-400">
                Step-by-step setup is in <span className="text-zinc-200">How to Connect with Prompt Ops</span>,
                available once you have an account.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex min-h-11 items-center rounded-[5px] bg-emerald-500 px-5 py-2.5 text-[0.9rem] font-medium text-black transition hover:bg-emerald-400"
              >
                Create an account
              </Link>
              <Link
                href="/dashboard/connect"
                className="inline-flex min-h-11 items-center rounded-[5px] border border-zinc-700 px-5 py-2.5 text-[0.9rem] font-medium text-zinc-200 transition hover:bg-zinc-800"
              >
                Sign in to connect
              </Link>
            </div>
          </div>
        </div>

        <VersionPreview />
      </div>
    </section>
  );
}

/** Section heading. Sentence case with a full stop — the editorial voice. */
function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="max-w-[850px] text-[clamp(1.75rem,3vw,2.2rem)] leading-[1.14] font-[650] tracking-[-0.035em] text-white">
      {children}
    </h2>
  );
}

export default function Home() {
  return (
    <main className="font-system min-h-screen bg-zinc-950 text-white">
      <nav className="border-b border-zinc-800/70">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-emerald-500 font-mono text-sm font-bold text-black">
              &gt;_
            </div>
            <span className="text-[1.05rem] font-[650] tracking-[-0.02em]">PromptOps</span>
          </Link>

          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              href="#how-it-works"
              className="inline-flex min-h-10 items-center rounded-[5px] px-4 py-2 text-[0.95rem] font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              How it works
            </Link>
            <Link
              href="#features"
              className="inline-flex min-h-10 items-center rounded-[5px] px-4 py-2 text-[0.95rem] font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              Features
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center rounded-[5px] px-4 py-2 text-[0.95rem] font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="ml-1 inline-flex min-h-10 items-center rounded-[5px] bg-emerald-500 px-5 py-2 text-[0.95rem] font-medium text-black transition hover:bg-emerald-400"
            >
              Get started
            </Link>
            {/* On the public pages too: the theme is a reading preference, and
                someone deciding whether to sign up is reading. */}
            <ThemeToggle className="ml-1" />
          </div>
        </div>
      </nav>

      {/* Hero — left-aligned, so the headline and the lede share one edge and
          the eye has a single place to start. */}
      <section className="mx-auto max-w-[1200px] px-6 pt-[5.8rem] pb-[4.6rem]">
        <h1 className="max-w-[900px] text-[clamp(2.55rem,10vw,3.75rem)] leading-[1.14] font-[750] tracking-[-0.035em]">
          Version-control your
          <br />
          <span className="text-emerald-500">AI prompts.</span>
        </h1>

        <p className="mt-6 max-w-[710px] text-[1.5rem] leading-[1.7] font-bold text-zinc-400">
          Store, version, and proxy your LLM prompts with full token analytics. The Git for
          prompts — built for engineering teams.
        </p>

        {/* One solid button and one plain text link. A second filled button
            would compete with the first and neither would read as the primary
            action. */}
        <div className="mt-8 flex flex-wrap items-center gap-[1.6rem]">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-[7px] bg-emerald-500 px-8 py-[0.8rem] text-[0.99rem] font-bold text-black transition hover:bg-emerald-400"
          >
            Open dashboard
          </Link>
          <Link
            href="#how-it-works"
            className="text-[0.99rem] font-bold text-emerald-400 underline-offset-4 transition hover:underline"
          >
            See how it works ↓
          </Link>
        </div>

        <p className="mt-6 text-[0.9rem] text-zinc-500">
          Prompts and their history are stored in PostgreSQL.
        </p>
      </section>

      {/* Directly under the hero: "what is this" is followed by "how would I
          use it". The editor setup guide needs an account, so it now lives on
          /dashboard/connect and this section only points to it. */}
      <HowItWorks />

      <section
        id="features"
        className="scroll-mt-8 border-t border-zinc-800/70 py-[3.8rem]"
      >
        <div className="mx-auto max-w-[1200px] px-6">
          <SectionHeading>Built for the prompt lifecycle.</SectionHeading>
          <p className="mt-5 mb-10 max-w-[710px] text-[1.075rem] leading-[1.7] text-zinc-400">
            Authentication, workspace roles, prompt storage, version history, variable previews,
            and token analytics all work today. Running a prompt against a model is
            development-only for now.
          </p>

          <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title}>
                <div className="flex items-center gap-3">
                  <span className="font-system-mono text-[0.85rem] text-emerald-500">
                    {feature.icon}
                  </span>
                  <h3 className="text-[1.075rem] font-[650] tracking-[-0.02em] text-zinc-100">
                    {feature.title}
                  </h3>
                </div>

                <p className="mt-3 text-[0.95rem] leading-[1.65] text-zinc-400">
                  {feature.description}
                </p>

                {feature.href && (
                  <Link
                    href={feature.href}
                    className="mt-3 inline-flex items-center gap-2 text-[0.9rem] font-medium text-emerald-400 underline-offset-4 transition hover:underline focus-visible:outline-2 focus-visible:outline-emerald-400"
                  >
                    {feature.cta} <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-800/70 py-[2.4rem]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 text-[0.85rem] text-zinc-500">
          <span>PromptOps — version control for prompts and the code they generate.</span>
          <span className="font-system-mono">CSI 441 · Team C</span>
        </div>
      </footer>
    </main>
  );
}
