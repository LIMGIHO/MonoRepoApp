// MoneyBook 수집기 유저스크립트 빌드 (esbuild).
// - @packages/money 어댑터/해시를 그대로 재사용해 단일 .user.js 로 번들링.
// - 출력: dist/money-book.user.js  +  ../money-book/public/money-book.user.js (로컬 설치용)
import { build, context } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));

// ── 빌드마다 patch 버전 자동 +1 (watch/dev 제외) ──────────────
// 매 빌드 새 버전 → Tampermonkey 가 "업데이트"로 인식해 재설치가 명확해진다.
// package.json 과 웹앱의 LATEST_USERSCRIPT_VERSION 을 함께 갱신해 둘이 어긋나지 않게 한다.
function bumpPatchVersion() {
  const parts = String(pkg.version).split('.').map((n) => parseInt(n, 10) || 0);
  parts[2] = (parts[2] ?? 0) + 1;
  const next = parts.join('.');
  pkg.version = next;
  writeFileSync(resolve(__dirname, 'package.json'), JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  try {
    const usePath = resolve(__dirname, '../money-book/src/lib/use-userscript.ts');
    const src = readFileSync(usePath, 'utf8').replace(
      /export const LATEST_USERSCRIPT_VERSION = '[^']*';/,
      `export const LATEST_USERSCRIPT_VERSION = '${next}';`,
    );
    writeFileSync(usePath, src, 'utf8');
  } catch (e) {
    console.warn('[userscript] LATEST_USERSCRIPT_VERSION 동기화 실패(무시 가능):', e?.message ?? e);
  }
  console.log(`[userscript] version bump → ${next}`);
}

const watch = process.argv.includes('--watch');
if (!watch) bumpPatchVersion();

// ── 환경(빌드 타임 상수) ─────────────────────────────────────
const SUPABASE_URL = process.env.MB_SUPABASE_URL || 'https://ruzsvvzimcwzlsfhefnl.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  process.env.MB_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_blhJxSaXM8O8QAr69PzqaQ_TMu80UCE';
// .user.js 를 호스팅할 베이스 URL (자동 업데이트용 @downloadURL/@updateURL)
//   우선순위: 1) 명시적 MB_USERSCRIPT_HOST  2) Vercel 빌드 시 자동 주입되는 프로덕션 도메인
//             3) 로컬 개발 기본값. Vercel 에선 별도 env 설정 없이도 올바른 도메인이 박힌다.
const HOST_BASE =
  process.env.MB_USERSCRIPT_HOST ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:3000');
const VERSION = pkg.version;

const supabaseHost = new URL(SUPABASE_URL).host;

const header = `// ==UserScript==
// @name         MoneyBook 수집기
// @namespace    https://moneybook.app/
// @version      ${VERSION}
// @description  은행/페이 거래내역을 MoneyBook 가계부로 자동 수집합니다. (확장프로그램 대체)
// @author       MoneyBook
// @match        http://localhost:*/*
// @match        https://*.vercel.app/*
// @match        https://*.wooribank.com/*
// @match        https://bank.shinhan.com/*
// @match        https://pay.naver.com/*
// @run-at       document-idle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_removeValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @connect      ${supabaseHost}
// @downloadURL  ${HOST_BASE}/money-book.user.js
// @updateURL    ${HOST_BASE}/money-book.user.js
// @noframes
// ==/UserScript==
`;

const distFile = resolve(__dirname, 'dist/money-book.user.js');
const publicFile = resolve(__dirname, '../money-book/public/money-book.user.js');

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: [resolve(__dirname, 'src/main.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: header },
  outfile: distFile,
  define: {
    __SUPABASE_URL__: JSON.stringify(SUPABASE_URL),
    __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(SUPABASE_PUBLISHABLE_KEY),
    __USERSCRIPT_VERSION__: JSON.stringify(VERSION),
  },
};

function copyToPublic() {
  try {
    const publicDir = dirname(publicFile);
    if (existsSync(publicDir)) {
      mkdirSync(publicDir, { recursive: true });
      copyFileSync(distFile, publicFile);
      console.log(`[userscript] copied → ${publicFile}`);
    }
  } catch (e) {
    console.warn('[userscript] public 복사 실패(무시 가능):', e?.message ?? e);
  }
}

if (watch) {
  const ctx = await context({
    ...options,
    plugins: [
      {
        name: 'copy-public',
        setup(b) {
          b.onEnd((r) => {
            if (r.errors.length === 0) {
              copyToPublic();
              console.log(`[userscript] rebuilt ${new Date().toLocaleTimeString()}`);
            }
          });
        },
      },
    ],
  });
  await ctx.watch();
  console.log('[userscript] watching…');
} else {
  mkdirSync(dirname(distFile), { recursive: true });
  await build(options);
  copyToPublic();
  console.log(`[userscript] built → ${distFile}`);
}
