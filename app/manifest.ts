import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "콜타임",
    short_name: "콜타임",
    description: "일촬표, 콜타임, 컷 체크, 로케, 일정을 현장에서 바로",
    // ?app=1 lets the home screen jump straight to the production last opened on this phone.
    start_url: "/?app=1",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8f5ee",
    theme_color: "#f8f5ee",
    lang: "ko",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
