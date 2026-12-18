import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/strings";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "마디마다 세 음을 옮겨 ii–V–I 쉘 보이싱을 밴드와 함께 연주하는 콤보 게임",
    start_url: "./",
    scope: "./",
    display: "fullscreen",
    orientation: "landscape",
    background_color: "#10142a",
    theme_color: "#10142a",
    lang: "ko",
    icons: [
      { src: "icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
