import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/strings";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "코드 이름을 보고 쉘 보이싱을 건반에서 눌러 맞히는 콤보 게임",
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
