import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.config';

export default defineConfig({
  plugins: [crx({ manifest })],
  build: {
    rollupOptions: {
      input: {
        popup: 'src/popup/index.html',
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  define: {
    __SUPABASE_URL__: JSON.stringify(
      'https://ruzsvvzimcwzlsfhefnl.supabase.co',
    ),
    __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(
      'sb_publishable_blhJxSaXM8O8QAr69PzqaQ_TMu80UCE',
    ),
    __WEBAPP_URL__: JSON.stringify('http://localhost:3000'),
    __SUPABASE_PROJECT_REF__: JSON.stringify('ruzsvvzimcwzlsfhefnl'),
  },
});
