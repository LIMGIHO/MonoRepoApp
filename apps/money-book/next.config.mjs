import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@packages/money', '@packages/ui'],
  reactStrictMode: true,
  // 모노레포 root 명시 (Vercel/로컬 lockfile 경고 제거)
  outputFileTracingRoot: path.join(__dirname, '../../'),
};

export default nextConfig;
