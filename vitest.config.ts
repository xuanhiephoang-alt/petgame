import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // tests/e2e/*.test.ts: pure helpers of the e2e tests; Playwright takes only *.spec.ts.
    include: ["packages/**/src/**/*.test.ts", "scripts/**/*.test.mjs", "tools/models/**/*.test.ts", "tests/e2e/*.test.ts"],
  },
});
