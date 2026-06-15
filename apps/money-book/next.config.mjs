import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@packages/money', '@packages/ui'],
  reactStrictMode: true,
  // 모노레포 root 명시 (Vercel/로컬 lockfile 경고 제거)
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // 동적 페이지(쿠키 의존)의 client Router Cache 무효화.
  // 네비게이션마다 서버에서 새로 가져와 stale RSC payload(카테고리 불일치) 방지.
  experimental: {
    staleTimes: { dynamic: 0, static: 0 },
  },
};

export default nextConfig;
