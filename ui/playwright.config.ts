import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const API_PORT = 8100
const UI_PORT = 5174
// The API always uses ./cheddar.db in its working directory, so this folder holds the throwaway DB.
const DB_DIR = path.resolve(import.meta.dirname, 'e2e/.tmp')
fs.mkdirSync(DB_DIR, { recursive: true })

export default defineConfig({
  testDir: './e2e',
  // One shared database, so tests cannot run in parallel.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${UI_PORT}`,
    trace: 'on-first-retry',
    timezoneId: 'UTC',
    locale: 'en-US',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: `uv run --project .. uvicorn main:app --app-dir ../api --port ${API_PORT}`,
      cwd: DB_DIR,
      // The Recurring page's statuses depend on the API's date, so pin it to the seed's anchor day.
      env: { CHEDDAR_TODAY: '2026-12-19' },
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npx vite --port ${UI_PORT} --strictPort --host 127.0.0.1`,
      env: { VITE_API_URL: `http://127.0.0.1:${API_PORT}` },
      url: `http://127.0.0.1:${UI_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})

export { API_PORT, DB_DIR }
