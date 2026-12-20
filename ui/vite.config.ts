import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The Playwright specs under e2e/ are run by `npm run e2e`, not Vitest.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
})
