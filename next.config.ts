import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // These parsers load workers/fonts from their installed Node.js packages.
  serverExternalPackages: ["pdf-parse", "pdfmake", "mammoth", "exceljs"],
  // `pdfmake/fonts/Roboto.js` names its four .ttf files as absolute paths
  // (`__dirname + "/Roboto/Roboto-Regular.ttf"`) and reads them at runtime, so
  // the tracer only ever sees the module, never the fonts it points at. On a
  // serverless host the function then ships without them and PDF export fails
  // with ENOENT — locally it passes, because node_modules is right there.
  //
  // Keyed to the routes that actually generate a PDF (`encodeFileText`) rather
  // than globally, so the other 34 routes don't each carry ~700 KB of fonts
  // they never open. The `*` key also matches the nested `[versionId]`
  // download route, which does not need them — three traces instead of two is
  // a fair price for not hand-escaping `[id]` into a picomatch glob.
  //
  // After changing this, confirm the fonts are really in the trace:
  //   node -e "console.log(require('./.next/server/app/api/prompts/[id]/files/route.js.nft.json').files.filter(f=>f.endsWith('.ttf')))"
  outputFileTracingIncludes: {
    "/api/prompts/*/files": ["./node_modules/pdfmake/fonts/**/*"],
    "/api/prompts/*/run": ["./node_modules/pdfmake/fonts/**/*"],
  },
  turbopack: {
    // Pin the workspace root: this project sits under a parent directory that
    // also holds a lockfile, which Turbopack would otherwise infer as the root.
    root: process.cwd(),
  },
};

export default nextConfig;
