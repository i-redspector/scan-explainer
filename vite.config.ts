import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // aiconnect.html is the small page the sign in popup comes back to, so it is built beside the app.
  build: { rollupOptions: { input: ['index.html', 'aiconnect.html'] } },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
