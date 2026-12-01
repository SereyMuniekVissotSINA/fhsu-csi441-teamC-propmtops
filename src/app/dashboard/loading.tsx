import { container, panel, skeleton } from "@/lib/ui";

/**
 * Streamed while a dashboard page's server component runs its queries.
 *
 * One file at the `/dashboard` level rather than one per page: this is the
 * Suspense boundary around the layout's `children`, so every nested surface —
 * the workspace view, the library, runs, team, analytics, a single prompt —
 * gets it without each page carrying its own copy. The layout itself stays
 * outside the boundary, which is the point: the nav bar and the account menu
 * render immediately and stay interactive while the body loads, so switching
 * surfaces feels instant even when the queries behind one are slow.
 *
 * Shaped like the pages it stands in for — breadcrumb, title row, a couple of
 * panels — so the layout does not jump when the real content replaces it.
 */
export default function DashboardLoading() {
  return (
    <main className={`${container} py-8`} aria-busy="true">
      {/* Announced once rather than per placeholder: a screen reader should
          hear "loading", not thirteen anonymous boxes. */}
      <p role="status" className="sr-only">
        Loading this page’s content…
      </p>

      <div className={`${skeleton} mb-4 h-4 w-48`} />

      <div className="mb-8 flex items-center gap-3">
        <div className={`${skeleton} h-9 w-9 shrink-0`} />
        <div className={`${skeleton} h-7 w-64`} />
        <div className={`${skeleton} ml-auto h-9 w-32`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-2">
          {[0, 1, 2].map((row) => (
            <div key={row} className={`${panel} space-y-3 p-4`}>
              <div className={`${skeleton} h-4 w-3/4`} />
              <div className={`${skeleton} h-3 w-1/2`} />
            </div>
          ))}
        </div>

        <div className={`${panel} space-y-3`}>
          <div className={`${skeleton} h-5 w-1/3`} />
          <div className={`${skeleton} h-3 w-1/4`} />
          <div className={`${skeleton} h-48 w-full`} />
          <div className={`${skeleton} h-3 w-2/3`} />
        </div>
      </div>
    </main>
  );
}
