/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { initialBundleBudget } from './build/initial-bundle-budget';

const api = { target: 'http://localhost:9190', changeOrigin: true };
const INITIAL_JAVASCRIPT_BUDGET = {
  warningBytes: 500_000,
  errorBytes: 1_000_000,
};

export default defineConfig({
  plugins: [
    react(),
    !process.env['VITEST'] && babel({ presets: [reactCompilerPreset()] }),
    initialBundleBudget(INITIAL_JAVASCRIPT_BUDGET),
  ],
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
