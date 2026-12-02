"use client";

import { useState } from "react";

// The terminal card and its copy control, shared by every guide in the app.
//
// Extracted from `setup-guide.tsx`, which owned the only copy of them until the
// setup walkthrough needed the same thing. A command someone is meant to paste
// has to look identical wherever it appears — a second, slightly different
// implementation is how a guide starts contradicting itself.
//
// Visual language matches the landing page: 5px corners, native system stacks,
// mono set at 0.9rem/1.9 so a pasted command stays readable at a glance.

/**
 * Copy to clipboard with a visible outcome.
 *
 * The failure branch is not decoration: `navigator.clipboard` is undefined
 * outside a secure context, so a reader on a plain-HTTP host would otherwise
 * click a button that silently does nothing.
 *
 * Its own small ghost style rather than `action` from ui.ts — this sits inside
 * a card header at 0.8rem, where a full-size bordered button would dominate the
 * code it belongs to.
 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2400);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className="rounded-[3px] px-2 py-1 text-[0.8rem] text-zinc-400 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : "Copy"}
    </button>
  );
}

/**
 * A terminal-style card: title row with a copy control, then the content in
 * mono. `prompt` draws the leading marker on each line, which is what makes a
 * shell block read as something to run rather than something to read.
 */
export function Block({
  title,
  hint,
  code,
  label,
  prompt = false,
  wrap = false,
}: {
  title: string;
  hint?: string;
  code: string;
  label: string;
  prompt?: boolean;
  /**
   * Wrap long lines instead of scrolling sideways, with a hanging indent so a
   * wrapped command still reads as one line. Only the display changes — Copy
   * still copies the exact text.
   */
  wrap?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-[5px] border border-zinc-800 bg-zinc-950/70">
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-4 py-[0.65rem]">
        <div className="flex min-w-0 items-center gap-[0.7rem]">
          <span className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <i className="block h-2 w-2 rounded-full bg-zinc-700" />
            <i className="block h-2 w-2 rounded-full bg-zinc-700" />
            <i className="block h-2 w-2 rounded-full bg-zinc-700" />
          </span>
          <span className="truncate text-[0.8rem] text-zinc-300">{title}</span>
        </div>
        <CopyButton value={code} label={label} />
      </div>

      {hint ? (
        <p className="border-b border-zinc-800/60 px-4 py-2 text-[0.8rem] text-zinc-500">
          {hint}
        </p>
      ) : null}

      {/* Wide code scrolls inside its own box rather than widening the page. */}
      <pre
        className={
          wrap
            ? "font-system-mono px-4 py-[1.1rem] text-[0.875rem] leading-[1.8] break-words whitespace-pre-wrap text-zinc-200 [overflow-wrap:anywhere]"
            : "font-system-mono overflow-x-auto px-4 py-[1.1rem] text-[0.9rem] leading-[1.9] text-zinc-200"
        }
      >
        <code>
          {prompt
            ? code.split("\n").map((line, index) => (
                // Index as key: these are static command lines that never
                // reorder, and two steps can legitimately repeat a line.
                <span
                  key={index}
                  className={wrap ? "block pl-[1.2rem] -indent-[1.2rem]" : "block"}
                >
                  <span
                    className={wrap ? "inline-block w-[1.2rem] indent-0 text-emerald-400" : "mr-[0.65rem] text-emerald-400"}
                    aria-hidden="true"
                  >
                    ›
                  </span>
                  {line}
                </span>
              ))
            : code}
        </code>
      </pre>
    </div>
  );
}

/** Inline code inside prose. Mono at 0.9em so it sits on the text baseline. */
export function Code({ children }: { children: React.ReactNode }) {
  return <code className="font-system-mono text-[0.9em] text-emerald-400">{children}</code>;
}
