import type { NextConfig } from "next";

/**
 * 정적 내보내기 (설계서 14장): 서버 없이 파일만 올려도 돌아가게.
 * Cache Components와 Partial Prefetching은 정적 내보내기와 함께 쓸 수 없어서 끔 (Next.js 16 문서).
 */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  // 값이 없을 때도 빈 글자로 박아 두어야 점검용 코드가 보통 빌드에서 빠진다.
  env: { NEXT_PUBLIC_STAGE_QA: process.env.NEXT_PUBLIC_STAGE_QA ?? "" },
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
