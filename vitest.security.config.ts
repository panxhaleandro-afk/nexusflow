import { defineConfig } from "vitest/config";

// Run real Data API checks without the browser-only test setup.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/test/public-access.integration.test.ts"],
    maxWorkers: 2,
  },
});