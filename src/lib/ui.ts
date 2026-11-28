import { cn } from "@/lib/utils";

// Shared class strings for the application's pages, matching the visual
// language the landing page uses (#080808 / zinc / emerald).
//
// One definition per control, so a styling change lands everywhere at once
// rather than drifting between the dashboard, the library and the editor.

export const action =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-40";

export const primary = cn(
  action,
  "border-emerald-500 bg-emerald-500 text-black hover:bg-emerald-400",
);

/** For destructive controls, so "delete" never looks like "save". */
export const danger = cn(
  action,
  "border-red-900 text-red-300 hover:border-red-700 hover:bg-red-950/40",
);

export const field =
  "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400";

export const page = "min-h-screen bg-[#080808] text-white";

export const panel = "rounded-xl border border-zinc-800 bg-zinc-950/60 p-6";

// --- Layout primitives -------------------------------------------------------
//
// Structure only. Every colour below is one already used above — #080808 for
// the page, zinc-950/60 for a raised surface, zinc-800 for a divider, emerald
// for the active or affirmative state. These add shape, density and hierarchy;
// they do not introduce a palette.
//
// The arrangement follows the pattern most prompt tooling has converged on: a
// surface switcher at the top, an entity header that states what you are
// looking at and its current status, a dense body, and a footer that says how
// much of the data you are seeing.

/** One page's horizontal bounds. Every page uses this, so they line up. */
export const container = "mx-auto w-full max-w-6xl px-6";

/**
 * A panel with no padding of its own, for when the content supplies its own
 * rows — a table, or a pane with its own header strip.
 */
export const surface = "overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/60";

/** The strip at the top of a `surface`: title left, controls right. */
export const paneHeader =
  "flex flex-wrap items-center gap-3 border-b border-zinc-800 bg-zinc-900/30 px-4 py-2.5";

/** Small all-caps label above a group of controls or a list. */
export const sectionLabel =
  "text-xs font-medium tracking-wide text-zinc-400 uppercase";

// --- Tabs --------------------------------------------------------------------

/** Segmented switcher for top-level surfaces. Pairs with `tabItem`. */
export const tabBar = "flex flex-wrap items-center gap-1";

export const tabItem =
  "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

/** The selected tab reads as raised rather than merely coloured. */
export const tabItemActive = cn(
  tabItem,
  "border border-zinc-800 bg-zinc-900 text-white hover:text-white",
);

/** Underlined switcher for views *within* a page, subordinate to `tabBar`. */
export const subTabBar = "flex flex-wrap items-center gap-6 border-b border-zinc-800";

export const subTab =
  "-mb-px border-b-2 border-transparent px-1 pb-2.5 text-sm text-zinc-500 transition hover:text-zinc-200";

export const subTabActive = cn(subTab, "border-emerald-500 text-white");

// --- Breadcrumbs and entity headers -----------------------------------------

export const crumbs = "flex flex-wrap items-center gap-2 text-sm text-zinc-500";

export const crumb = "transition hover:text-zinc-200";

/** Title row: icon, name, status, then actions pushed to the right. */
export const entityHeader = "flex flex-wrap items-center gap-3";

/** The square glyph that anchors a title, so pages are told apart at a glance. */
export const entityIcon =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400";

export const entityTitle = "text-2xl font-semibold tracking-tight";

// --- Pills, badges and keys --------------------------------------------------

/** A read-only fact beside a title — a count, a score, a role. */
export const pill =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-1 text-xs text-zinc-400";

/** Affirmative state: restored, passing, current. */
export const pillOk = cn(pill, "border-emerald-900/70 bg-emerald-950/30 text-emerald-400");

/** Pending or requested — short of a failure, past a plain fact. */
export const pillWarn = cn(pill, "border-amber-900/70 bg-amber-950/20 text-amber-400");

/** Retired, archived, superseded. */
export const pillMuted = cn(pill, "text-zinc-600");

/** A keyboard shortcut printed on the control it triggers. */
export const kbd =
  "rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] leading-none text-zinc-400";

// --- Tables ------------------------------------------------------------------
//
// A row of facts reads faster in a table than in a card. These keep the
// borders on the cells rather than the rows, so columns stay legible when the
// text in them runs long.

/** Wrap every table: wide content scrolls here and never on the page body. */
export const tableWrap = "w-full overflow-x-auto";

export const table = "w-full border-collapse text-left text-sm";

export const th =
  "border-b border-zinc-800 px-4 py-2.5 text-xs font-medium tracking-wide text-zinc-500 uppercase";

export const td = "border-b border-zinc-800/60 px-4 py-3 align-top text-zinc-300";

/** Rows light up on hover so the one under the pointer is obvious. */
export const tr = "transition hover:bg-zinc-900/40";

/** The count-and-controls strip under a table. */
export const tableFooter =
  "flex flex-wrap items-center gap-3 border-t border-zinc-800 bg-zinc-900/30 px-4 py-2.5 text-xs text-zinc-500";

// --- Empty states ------------------------------------------------------------

/** Centred, quiet, and always says what to do next rather than only what is absent. */
export const emptyState =
  "flex flex-col items-center justify-center gap-2 px-6 py-14 text-center";

export const emptyIcon =
  "flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-600";

// --- Search ------------------------------------------------------------------

/** Full-width filter bar above a list, with room for a leading icon. */
export const searchWrap = "relative flex-1";

export const searchInput = cn(field, "pl-9");

// --- Code and editors --------------------------------------------------------

/** The line-number column beside a prompt body. */
export const gutter =
  "select-none border-r border-zinc-800 bg-zinc-900/30 px-3 py-3 text-right font-mono text-xs leading-6 text-zinc-600";

/** A code surface: the prompt body, a preview, a shell snippet. */
export const code =
  "overflow-x-auto bg-black/40 p-4 font-mono text-xs leading-6 whitespace-pre-wrap text-zinc-300";
