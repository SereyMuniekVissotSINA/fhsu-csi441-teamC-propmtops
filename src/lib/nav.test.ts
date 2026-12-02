import assert from "node:assert/strict";
import test from "node:test";

import { isCurrentSurface } from "./nav";

// The surfaces the dashboard bar lists, kept in step with
// `src/app/dashboard/layout.tsx`.
const SURFACES = [
  "/dashboard",
  "/dashboard/team",
  "/dashboard/analytics",
  "/dashboard/connect",
  "/dashboard/docs",
  "/dashboard/setup",
];

/** Every surface the bar would mark as current for one path. */
function currentFor(pathname: string): string[] {
  return SURFACES.filter((href) => isCurrentSurface(pathname, href));
}

test("the overview is current only on the overview itself", () => {
  assert.deepEqual(currentFor("/dashboard"), ["/dashboard"]);

  // The whole reason /dashboard is matched exactly: prefix-matching would
  // leave it lit on every page in the app.
  assert.equal(isCurrentSurface("/dashboard/team", "/dashboard"), false);
  assert.equal(isCurrentSurface("/dashboard/runs/abc123", "/dashboard"), false);
});

test("a surface stays current while reading one of its children", () => {
  // Every surface in the bar is currently a leaf, so this asserts the rule
  // directly: a child path keeps its parent lit. Without it, adding a nested
  // route under any tab would silently stop highlighting that tab.
  assert.equal(isCurrentSurface("/dashboard/team/abc123", "/dashboard/team"), true);
  assert.equal(isCurrentSurface("/dashboard/docs/cli", "/dashboard/docs"), true);
  assert.deepEqual(currentFor("/dashboard/team"), ["/dashboard/team"]);
});

test("exactly one surface is ever current", () => {
  for (const pathname of [
    "/dashboard",
    "/dashboard/team",
    "/dashboard/analytics",
    "/dashboard/connect",
    "/dashboard/docs",
    "/dashboard/setup",
  ]) {
    assert.equal(currentFor(pathname).length, 1, `${pathname} should match one surface`);
  }
});

test("a page with no surface of its own marks none, rather than guessing", () => {
  // Prompts and the library are reached by link rather than a tab. Lighting up
  // a neighbour would be a lie.
  assert.deepEqual(currentFor("/dashboard/prompts/abc123"), []);
  assert.deepEqual(currentFor("/dashboard/profile"), []);
  assert.deepEqual(currentFor("/dashboard/explorer"), []);
  // Runs are reached from the overview's card rather than a tab of their own.
  assert.deepEqual(currentFor("/dashboard/runs"), []);
  assert.deepEqual(currentFor("/dashboard/runs/abc123"), []);
});

test("a prompt's own analytics does not light up token analytics", () => {
  // Both paths end in "analytics"; only one of them is the surface. This is
  // what a naive `pathname.includes(...)` would get wrong.
  assert.deepEqual(currentFor("/dashboard/prompts/abc123/analytics"), []);
});

test("a sibling whose name extends another's does not light it up", () => {
  assert.equal(isCurrentSurface("/dashboard/teams", "/dashboard/team"), false);
  assert.equal(isCurrentSurface("/dashboard/setup-wizard", "/dashboard/setup"), false);
});

test("a trailing slash is the same page", () => {
  assert.equal(isCurrentSurface("/dashboard/", "/dashboard"), true);
  assert.equal(isCurrentSurface("/dashboard/team/", "/dashboard/team"), true);
});
