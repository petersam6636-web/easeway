import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Easeway",
    short_name: "Easeway",
    description: "Make report card preparation easy",
    start_url: "/home",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#1d4ed8",
    icons: [
      {
        src: "/easeway-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
