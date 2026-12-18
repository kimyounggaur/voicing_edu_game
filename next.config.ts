import type { NextConfig } from "next";

/**
 * 정적 내보내기 (설계서 14장): 서버 없이 파일만 올려도 돌아가게.
 * Cache Components와 Partial Prefetching은 정적 내보내기와 함께 쓸 수 없어서 끔 (Next.js 16 문서).
 */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
