import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  maxFailures: process.env.CI ? 0 : 3,
  use: { actionTimeout: 6_000, baseURL: 'http://localhost:5199', viewport: { width: 375, height: 740 }, timezoneId: 'Europe/Madrid' },
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199',
    env: { VITE_SUPABASE_URL: 'http://localhost:54999', VITE_SUPABASE_KEY: 'pruebas' },
  },
})
