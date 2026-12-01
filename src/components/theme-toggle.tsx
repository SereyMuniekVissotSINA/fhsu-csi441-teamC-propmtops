"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export type Theme = "dark" | "vanilla";

const STORAGE_KEY = "promptops-theme";

/**
 * The theme is not React state — it is an attribute on `<html>`, written by
 * the inline bootstrap in `app/layout.tsx` before the first paint. So it is
 * read as an external store rather than mirrored into `useState`: mirroring
 * means a render with the wrong icon, then an effect, then a second render,
 * and the first of those is visible.
 */
function subscribe(onChange: () => void): () => void {
  // An observer rather than a private listener list, so the button still
  // follows along if anything else ever sets the attribute.
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function getSnapshot(): Theme {
  return document.documentElement.dataset.theme === "vanilla" ? "vanilla" : "dark";
}

/**
 * What the server rendered. It must match the `data-theme` on `<html>` in
 * `layout.tsx`, or hydration starts from a different icon than the markup
 * shows. The bootstrap may already have changed it in the browser; React
 * re-renders with the real value immediately after hydrating.
 */
function getServerSnapshot(): Theme {
  return "dark";
}

/** Switch between the dark and vanilla palettes. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const next: Theme = theme === "vanilla" ? "dark" : "vanilla";
  const label = theme === "vanilla" ? "Switch to dark" : "Switch to vanilla";

  function choose() {
    // Writing the attribute is what changes the palette; the observer above
    // turns that into a re-render, so there is no second source of truth.
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage is unavailable in some privacy modes. The theme still applies
      // to this page; it just will not be remembered.
    }
  }

  return (
    <button
      type="button"
      onClick={choose}
      // Both the tooltip and the accessible name, so the control works whether
      // someone is hovering it or listening to it.
      title={label}
      aria-label={label}
      className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${className}`}
    >
      {theme === "vanilla" ? (
        <Moon size={16} aria-hidden="true" />
      ) : (
        <Sun size={16} aria-hidden="true" />
      )}
    </button>
  );
}
