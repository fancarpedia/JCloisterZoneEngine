import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/main/ts/**/*.test.ts"],
    environment: "node",
    // the AI self-play and builder-AI tests play whole games (10-30 s each, more under a parallel
    // run). vitest 0.34 never enforced its 5 s default on them (a synchronous test blocks the timer);
    // vitest 5 does, so they get an explicit limit — still catching a real hang
    testTimeout: 300_000,
    // an engine "#error" log line fails the test that caused it, unless the test expects it
    setupFiles: ["src/main/ts/engine-error-log.test-helper.ts"],
  },
});
