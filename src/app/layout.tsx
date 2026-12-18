import type { Metadata, Viewport } from "next";
import "./globals.css";
import { APP_NAME } from "@/lib/strings";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "코드 이름을 보고 쉘 보이싱을 건반에서 눌러 맞히는 3분 콤보 게임",
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#10142a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
