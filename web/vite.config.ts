import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const laravel = process.env.BD_API ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Same origin for the portal: Sanctum cookie auth and CSRF just work in dev.
    proxy: {
      '/api': laravel,
      '/sanctum': laravel,
      '/login': laravel,
      '/logout': laravel,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
})
