import type { NextAuthConfig } from "next-auth";

import { hasSessionCookie, SESSION_IDLE_SECONDS, sessionExpired } from "@/lib/session-policy";

// Edge-safe half of the config: no Prisma, no bcryptjs. `src/proxy.ts` boots
// NextAuth from this alone so it can run on the edge runtime.
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  // `maxAge` is the idle timeout: the proxy re-signs the cookie with a fresh
  // expiry on every page request, so the session only lapses after this long
  // without activity. The absolute limit is enforced in the `jwt` callback.
  session: { strategy: "jwt", maxAge: SESSION_IDLE_SECONDS },
  providers: [],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      // `user` is only present on the sign-in pass; later calls just carry the
      // token through. Auth.js types `user.id` as optional, hence the guard.
      if (user?.id) {
        token.id = user.id;
        token.role = user.role;
        token.loginAt = Date.now();
      }

      // Returning null clears the session cookie: the user must sign in again.
      if (sessionExpired(token.loginAt)) return null;

      // The profile page calls `unstable_update` after saving, so the header
      // shows the new name and email without signing out and back in.
      if (trigger === "update" && session?.user) {
        if (typeof session.user.name === "string") token.name = session.user.name;
        if (typeof session.user.email === "string") token.email = session.user.email;
      }
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id;
      if (token.role) session.user.role = token.role;
      return session;
    },
    authorized({ auth, request }) {
      const isLoggedIn = Boolean(auth?.user);
      const path = request.nextUrl.pathname;
      const isOnProtected = path === "/dashboard" || path.startsWith("/dashboard/");
      if (isOnProtected && !isLoggedIn) {
        const login = new URL("/login", request.nextUrl);
        login.searchParams.set("next", path + request.nextUrl.search);
        // A session cookie that no longer yields a session means it timed out,
        // so the sign-in page can say why rather than looking like a fault.
        if (hasSessionCookie(request.cookies.getAll().map((cookie) => cookie.name))) {
          login.searchParams.set("reason", "expired");
        }
        return Response.redirect(login);
      }

      if (isOnProtected) return isLoggedIn;
      return true;
    },
  },
} satisfies NextAuthConfig;
