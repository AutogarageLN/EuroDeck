import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EuroDeck — Europees B2B Autotransport",
    short_name: "EuroDeck",
    description:
      "B2B Europees autotransportplatform met live beschikbaarheidskaart, afhaalmachtigingen en fotoregistratie.",
    start_url: "/driver",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0F0F11",
    theme_color: "#0F0F11",
    lang: "nl",
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
