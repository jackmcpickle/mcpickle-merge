import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative links, because GitHub Pages serves the game from a subfolder.
  base: './',
  // Three.js alone is over the default limit.
  build: { chunkSizeWarningLimit: 700 },
  test: { include: ['src/**/*.test.ts'] },
})
