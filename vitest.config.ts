import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/main/ts/**/*.test.ts"],
    environment: "node",
    // an engine "#error" log line fails the test that caused it, unless the test expects it
    setupFiles: ["src/main/ts/engine-error-log.test-helper.ts"],
  },
});
