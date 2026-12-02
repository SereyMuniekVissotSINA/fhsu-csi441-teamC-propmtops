import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Sans, Instrument_Serif } from "next/font/google";

import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The vanilla theme's pair. Loaded always rather than conditionally, because
// the theme is chosen in the browser and a font that arrives after the switch
// shows as a reflow mid-click.
const appSans = Instrument_Sans({
  variable: "--font-app-sans",
  subsets: ["latin"],
});

const appSerif = Instrument_Serif({
  variable: "--font-app-serif",
  weight: "400",
  subsets: ["latin"],
});

// Applied before first paint, so a reload in vanilla does not flash the dark
// palette. Inline and synchronous on purpose: anything deferred is a frame too
// late. Wrapped because storage throws outright in some privacy modes.
const THEME_BOOTSTRAP = `
(function () {
  try {
    var saved = localStorage.getItem("promptops-theme");
    var theme = saved === "vanilla" || saved === "dark"
      ? saved
      : (window.matchMedia("(prefers-color-scheme: light)").matches ? "vanilla" : "dark");
    document.documentElement.dataset.theme = theme;
  } catch (_) {
    document.documentElement.dataset.theme = "dark";
  }
})();
`;

export const metadata: Metadata = {
  title: "Prompt Ops",
  description: "CSI 441 — Team C",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // `suppressHydrationWarning` because the bootstrap script below sets
      // `data-theme` before React hydrates, so the server's markup and the
      // client's first read of it legitimately differ on this one attribute.
      suppressHydrationWarning
      data-theme="dark"
      className={`${geistSans.variable} ${geistMono.variable} ${appSans.variable} ${appSerif.variable} h-full antialiased`}
    >
      <head>
        {/* Also `suppressHydrationWarning`: the browser runs this script before
            React hydrates, and React then reports the executed inline script's
            contents as a server/client mismatch on every page load. */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
