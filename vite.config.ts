import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Three.js alone is over the default limit.
  build: { chunkSizeWarningLimit: 700 },
  test: { include: ['src/**/*.test.ts'] },
})
