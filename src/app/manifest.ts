import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "\u0645\u062a\u062c\u0631\u0643 | Matjark",
    short_name: "\u0645\u062a\u062c\u0631\u0643",
    description: "\u0627\u0643\u062a\u0634\u0641 \u0648\u062a\u0633\u0648\u0642 \u0645\u0646 \u0627\u0644\u0645\u062a\u0627\u062c\u0631 \u0627\u0644\u0645\u062d\u0644\u064a\u0629 \u0641\u064a \u0645\u0643\u0627\u0646 \u0648\u0627\u062d\u062f.",
    lang: "ar", dir: "rtl", start_url: "/", display: "standalone",
    background_color: "#ffffff", theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512x512-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
