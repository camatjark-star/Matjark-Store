import type { NextConfig } from "next";

const importRuntimeFiles = [
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  "node_modules/@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz",
  "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
];

const imageRemotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  { protocol: "https", hostname: "**.supabase.co" },
  { protocol: "https", hostname: "safka.fra1.cdn.digitaloceanspaces.com", pathname: "/media/**" },
];
const localSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
let localImageOptimization = false;
if (process.env.NODE_ENV !== "production" && localSupabaseUrl) {
  try {
    const local = new URL(localSupabaseUrl);
    if (["127.0.0.1", "localhost", "[::1]"].includes(local.hostname)) {
      imageRemotePatterns.push({ protocol: local.protocol.slice(0, -1) as "http" | "https", hostname: local.hostname, port: local.port, pathname: "/storage/v1/**" });
      localImageOptimization = process.env.MATJARK_RUN_LOCAL_E2E === "1";
    }
  } catch { /* Invalid local configuration is rejected by the Supabase client. */ }
}

const nextConfig: NextConfig = {
  distDir: process.env.MATJARK_NEXT_DIST_DIR || ".next",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  serverExternalPackages: ["tesseract.js", "tesseract.js-core", "@napi-rs/canvas", "@tesseract.js-data/ara", "@tesseract.js-data/eng"],
  outputFileTracingIncludes: {
    "/api/admin/products/import/preview": importRuntimeFiles,
    "/api/merchant/products/import/preview": importRuntimeFiles,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  poweredByHeader: false,
  images: {
    remotePatterns: imageRemotePatterns,
    dangerouslyAllowLocalIP: localImageOptimization,
  },
};

export default nextConfig;
