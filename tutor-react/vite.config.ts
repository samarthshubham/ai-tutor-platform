/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = { target: 'http://localhost:9190', changeOrigin: true };

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4310,
    strictPort: true,
    proxy: { '/api': api, '/actuator': api },
  },
  preview: {
    port: 4310,
    strictPort: true,
    proxy: { '/api': api, '/actuator': api },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/test/**'],
      reporter: ['text-summary', 'lcov'],
      thresholds: { lines: 90, statements: 90, branches: 80 },
    },
  },
});
