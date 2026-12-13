import type { NextConfig } from "next";

const importRuntimeFiles = [
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  "node_modules/@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz",
  "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
];

const nextConfig: NextConfig = {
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
    remotePatterns: [{ protocol: "https", hostname: "**.supabase.co" }],
  },
};

export default nextConfig;
