"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isCurrentSurface, type Surface } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { tabBar, tabItem, tabItemActive } from "@/lib/ui";

// The surface switcher in the dashboard's top bar.
//
// A client component for one reason: marking the current surface needs the
// pathname, and `usePathname` is a hook. The layout around it stays a server
// component, so this is the smallest possible piece shipped to the browser —
// a list of links and a string comparison.
//
// It follows the same convention the workspace switchers on /dashboard and
// /dashboard/runs already use: `aria-current="page"` for assistive technology,
// `tabItemActive` for the eye. Before this the bar rendered every link
// identically, so the one page you were already on was indistinguishable from
// the six you were not.

export function NavTabs({ surfaces }: { surfaces: readonly Surface[] }) {
  const pathname = usePathname();

  return (
    // `tabBar` wraps by default, which is right for the workspace switchers
    // inside a page but wrong here: this sits in a fixed-height bar, so a
    // second row would be clipped rather than shown. Scrolling sideways keeps
    // every surface reachable on a narrow screen instead.
    <div className={cn(tabBar, "min-w-0 flex-nowrap overflow-x-auto")}>
      {surfaces.map((surface) => {
        const current = isCurrentSurface(pathname, surface.href);
        return (
          <Link
            key={surface.href}
            href={surface.href}
            aria-current={current ? "page" : undefined}
            className={cn(current ? tabItemActive : tabItem, "shrink-0")}
          >
            {surface.label}
          </Link>
        );
      })}
    </div>
  );
}
