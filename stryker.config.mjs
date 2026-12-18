const targets = {
  billMath: {
    files: ["src/utils/billMath.js"],
    tests: "tests/unit/bill-math.test.js",
  },
  printCore: {
    files: ["electron/print-core.cjs"],
    tests: "tests/unit/print-core.test.js tests/integration/print-pipeline.test.js",
  },
  buttonFlow: {
    files: ["src/utils/buttonFlow.js"],
    tests: "tests/unit/button-flow.test.js",
  },
  billTemplates: {
    files: ["src/utils/billTemplates.js:232-315"],
    tests: "tests/unit/layout-migration.test.js tests/unit/layout-rendering.test.js tests/integration/layout-fuzz.test.js",
  },
  networkSync: {
    files: [
      "src/utils/networkSync.js:1-37",
      "src/utils/networkSync.js:86-114",
      "src/utils/networkSync.js:143-165",
      "src/utils/networkSync.js:201-216",
      "src/utils/networkSync.js:234-312",
    ],
    tests: "tests/unit/network-sync.test.js",
  },
};

const targetName = process.env.TYEP_MUTATION_TARGET;
const target = targets[targetName];
if (!target) throw new Error(`Unknown TYEP_MUTATION_TARGET: ${targetName}`);

export default {
  testRunner: "command",
  commandRunner: {
    command: `npx vitest run ${target.tests} --reporter=dot`,
  },
  coverageAnalysis: "off",
  mutate: target.files,
  reporters: ["clear-text", "html", "json"],
  htmlReporter: { fileName: `reports/mutation/${targetName}/mutation.html` },
  jsonReporter: { fileName: `reports/mutation/${targetName}/mutation.json` },
  thresholds: { high: 80, low: 60, break: 0 },
  ignorePatterns: ["PFLTB", "TyepBuild", "**/*.app", "dist", "release", "coverage", "test-results", "reports"],
  concurrency: 2,
  timeoutMS: 60000,
  cleanTempDir: "always",
};
