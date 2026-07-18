import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@packages/money', '@packages/ui'],
  reactStrictMode: true,
  // 모노레포 root 명시 (Vercel/로컬 lockfile 경고 제거)
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // 가계부·기준일 설정은 이동 직후에도 즉시 반영해야 하므로 동적 화면 RSC 캐시를 비운다.
  experimental: {
    staleTimes: { dynamic: 0, static: 0 },
  },
};

export default nextConfig;
