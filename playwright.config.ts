import { defineConfig } from '@playwright/test'

try { process.loadEnvFile('.env') } catch { /* the voices may already be cached */ }

/** BASE_URL points the same tests at the live site. Without it they run against a local server. */
const baseURL = process.env.BASE_URL ?? 'http://localhost:3111'
export default defineConfig({
  testDir: 'tests/e2e', testMatch: '*.spec.ts', timeout: 90_000, fullyParallel: true, workers: 4, retries: 0, reporter: 'list',
  use: { baseURL, viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } },
  webServer: process.env.BASE_URL ? undefined : { command: 'npx next dev -p 3111', url: baseURL, reuseExistingServer: true, timeout: 60_000 },
})
