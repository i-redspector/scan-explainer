import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// The preview server sends the headers Vercel sends, so the browser tests run under the live site's security policy.
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const headers = Object.fromEntries(vercel.headers[0].headers.map(({ key, value }) => [key, value]));

export default defineConfig({
  plugins: [react()],
  // aiconnect.html is the small page the sign in popup comes back to, so it is built beside the app.
  build: { rollupOptions: { input: ['index.html', 'evals.html', 'aiconnect.html'] } },
  preview: { headers },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
