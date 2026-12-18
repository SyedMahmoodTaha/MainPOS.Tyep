import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.js", "tests/integration/**/*.test.js", "tests/long/**/*.test.js"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json"],
      include: [
        "src/utils/billMath.js",
        "src/utils/billTemplates.js",
        "src/utils/buttonFlow.js",
        "src/utils/networkSync.js",
        "electron/print-core.cjs",
      ],
      thresholds: {
        branches: 90,
        lines: 90,
        functions: 90,
        statements: 90,
      },
    },
  },
});
