import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

export default defineManifest({
  manifest_version: 3,
  name: 'MoneyBook 수집기',
  description: '은행 거래내역을 MoneyBook 가계부로 수집합니다.',
  version: pkg.version || '0.0.1',
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'MoneyBook',
  },
  background: {
    service_worker: 'src/background.ts',
    type: 'module',
  },
  permissions: ['activeTab', 'scripting', 'storage', 'cookies', 'tabs'],
  host_permissions: [
    'http://localhost:3000/*',
    'https://*.supabase.co/*',
    'https://*.wooribank.com/*',
    'https://bank.shinhan.com/*',
    'https://pay.naver.com/*',
  ],
  externally_connectable: {
    matches: ['http://localhost:3000/*', 'https://*.vercel.app/*'],
  },
  content_scripts: [
    {
      matches: ['https://*.wooribank.com/*'],
      js: ['src/content/woori.ts'],
      run_at: 'document_idle',
    },
    {
      matches: ['https://bank.shinhan.com/*'],
      js: ['src/content/shinhan.ts'],
      run_at: 'document_idle',
    },
    {
      matches: ['https://pay.naver.com/*'],
      js: ['src/content/naver-pay.ts'],
      run_at: 'document_idle',
    },
  ],
});
