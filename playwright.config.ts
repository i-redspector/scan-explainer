import { defineConfig } from '@playwright/test';

// The tests build their own copy with a made up site key, since Sign in with TensorPass shows only with a key.
const url = 'http://localhost:4173';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  use: {
    baseURL: url,
    // Set CHROMIUM_PATH to use a browser that is already installed.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4173 --strictPort',
    env: { VITE_TENSORPASS_SITE_KEY: 'tpk_playedKeyForTests0000' },
    url,
  },
});
