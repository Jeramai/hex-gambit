import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  server: { port: 4350, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
})
