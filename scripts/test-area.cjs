const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const area = String(process.argv[2] || "").toUpperCase();
const resultsDirectory = path.join(root, "test-results", "areas");
const tests = {
  A: ["tests/unit/bill-math.test.js"],
  B: ["tests/unit/layout-rendering.test.js"],
  C: ["tests/integration/print-pipeline.test.js", "tests/unit/print-core.test.js"],
  D: ["tests/unit/button-flow.test.js"],
  E: ["tests/unit/layout-migration.test.js", "tests/integration/layout-fuzz.test.js"],
  F: ["tests/unit/network-sync.test.js", "tests/integration/sync-snapshot.test.js"],
  G: ["tests/integration/update-model.test.js"],
  H: ["tests/integration/security-fuzz.test.js"],
  I: ["tests/integration/data-safety.test.js"],
  J: ["tests/long/print-soak.test.js"],
  K: ["tests/e2e/packaged-smoke.spec.js"],
  M: ["tests/integration/table-cycles.test.js"],
  N: ["tests/e2e/installed-cashier.spec.js"],
  O: ["tests/integration/test-techniques.test.js"],
  P: ["tests/integration/fuzz-destructive.test.js"],
  Q: ["tests/integration/chaos-recovery.test.js"],
  R: ["tests/integration/compatibility.test.js"],
  S: ["tests/integration/localization.test.js"],
  T: ["tests/integration/date-time.test.js"],
  U: ["tests/integration/baseline.test.js"],
  W: ["tests/integration/concurrency.test.js"],
  Y: ["tests/integration/management.test.js"],
};

if (area === "L" || area === "X") {
  process.stdout.write(`${area}: OWNER ACTION REQUIRED; this area cannot be run automatically.\n`);
  fs.mkdirSync(resultsDirectory, { recursive: true });
  fs.writeFileSync(
    path.join(resultsDirectory, `area-${area}.json`),
    JSON.stringify({
      area,
      tests: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      status: "OWNER ACTION REQUIRED",
      recordedAt: new Date().toISOString(),
    }, null, 2),
    "utf8",
  );
  process.exitCode = 2;
} else if (area === "V") {
  const completedGates = [];
  for (const command of [
    ["run", "test:static"],
    ["run", "test:coverage"],
    ["run", "test:mutation"],
  ]) {
    const result = spawnSync("npm", command, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
    if (result.error) throw result.error;
    completedGates.push({ command: command[1], passed: result.status === 0 });
    fs.mkdirSync(resultsDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(resultsDirectory, "area-V.json"),
      JSON.stringify({
        area,
        tests: completedGates.length,
        passed: completedGates.filter((gate) => gate.passed).length,
        failed: completedGates.filter((gate) => !gate.passed).length,
        skipped: 0,
        status: result.status === 0 && completedGates.length === 3 ? "PASS" : "FAIL",
        gates: completedGates,
        recordedAt: new Date().toISOString(),
      }, null, 2),
      "utf8",
    );
    if (result.status !== 0) process.exit(result.status || 1);
  }
} else if (!tests[area]) {
  throw new Error(`Unknown test area: ${area || "(empty)"}`);
} else {
  fs.mkdirSync(resultsDirectory, { recursive: true });
  const isPlaywright = area === "K" || area === "N";
  const outputFile = path.join(resultsDirectory, `area-${area}.${isPlaywright ? "playwright" : "vitest"}.json`);
  const args = isPlaywright
    ? ["node_modules/@playwright/test/cli.js", "test", ...tests[area], "--reporter=line"]
    : ["node_modules/vitest/vitest.mjs", "run", ...tests[area], "--reporter=default", "--reporter=json", `--outputFile=${outputFile}`];
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: "inherit",
    env: isPlaywright ? { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: outputFile } : process.env,
  });
  if (result.error) throw result.error;

  const report = fs.existsSync(outputFile) ? JSON.parse(fs.readFileSync(outputFile, "utf8")) : null;
  const totals = isPlaywright
    ? (() => {
      const counts = { tests: 0, passed: 0, failed: 0, skipped: 0 };
      const visit = (suites) => {
        for (const suite of suites || []) {
          for (const spec of suite.specs || []) {
            for (const test of spec.tests || []) {
              counts.tests += 1;
              if (test.status === "expected" || test.status === "passed") counts.passed += 1;
              else if (test.status === "skipped") counts.skipped += 1;
              else counts.failed += 1;
            }
          }
          visit(suite.suites);
        }
      };
      visit(report?.suites);
      return counts;
    })()
    : (report?.testResults || []).reduce((counts, file) => {
      for (const assertion of file.assertionResults || []) {
        counts.tests += 1;
        if (assertion.status === "passed") counts.passed += 1;
        else if (assertion.status === "failed") counts.failed += 1;
        else counts.skipped += 1;
      }
      return counts;
    }, { tests: 0, passed: 0, failed: 0, skipped: 0 });
  const status = totals.failed ? "FAIL" : !totals.tests || totals.skipped ? "NOT RUN" : "PASS";
  fs.writeFileSync(
    path.join(resultsDirectory, `area-${area}.json`),
    JSON.stringify({ area, ...totals, status, recordedAt: new Date().toISOString() }, null, 2),
    "utf8",
  );
  process.exitCode = result.status ?? 1;
}
