import { defineConfig } from 'vitest/config'

// Geometry, project round trips and frame processing compete for CPU on laptops.
export default defineConfig({
  test: {
    maxWorkers: 3,
    testTimeout: 30_000,
  },
})
