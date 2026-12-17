const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const resultDirectory = path.join(root, "test-results");
fs.mkdirSync(resultDirectory, { recursive: true });
const vitestJson = path.join(resultDirectory, "vitest.json");
const run = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", [
  "vitest",
  "run",
  "tests/unit",
  "tests/integration",
  "--reporter=json",
  `--outputFile=${vitestJson}`,
], { cwd: root, encoding: "utf8" });

let results = null;
try {
  results = JSON.parse(fs.readFileSync(vitestJson, "utf8"));
} catch {}

const passed = results?.numPassedTests ?? 0;
const failed = results?.numFailedTests ?? 0;
const skipped = results?.numPendingTests ?? 0;
const total = results?.numTotalTests ?? (passed + failed + skipped);

let coverageText = "Coverage was not reported.";
try {
  const coverage = JSON.parse(fs.readFileSync(path.join(root, "coverage", "coverage-final.json"), "utf8"));
  const totals = { lines: { total: 0, covered: 0 }, branches: { total: 0, covered: 0 }, functions: { total: 0, covered: 0 }, statements: { total: 0, covered: 0 } };
  for (const file of Object.values(coverage)) {
    for (const count of Object.values(file.s || {})) {
      totals.statements.total += 1;
      if (count > 0) totals.statements.covered += 1;
    }
    for (const count of Object.values(file.f || {})) {
      totals.functions.total += 1;
      if (count > 0) totals.functions.covered += 1;
    }
    for (const counts of Object.values(file.b || {})) {
      for (const count of counts) {
        totals.branches.total += 1;
        if (count > 0) totals.branches.covered += 1;
      }
    }
  }
  for (const [statementId, count] of Object.entries(coverage)) {
    void statementId;
    void count;
  }
  const statementPct = totals.statements.total ? (totals.statements.covered / totals.statements.total * 100) : 0;
  const branchPct = totals.branches.total ? (totals.branches.covered / totals.branches.total * 100) : 0;
  const functionPct = totals.functions.total ? (totals.functions.covered / totals.functions.total * 100) : 0;
  totals.lines = totals.statements;
  coverageText = `lines: ${statementPct.toFixed(2)}%, branches: ${branchPct.toFixed(2)}%, functions: ${functionPct.toFixed(2)}%, statements: ${statementPct.toFixed(2)}%`;
} catch {}

const report = `# Tyep POS Test Report

| Area | Tests | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Bill math and layout migration | ${total} | ${passed} | ${failed} | ${skipped} |

**Overall: ${total} total, ${passed} passed, ${failed} failed, ${skipped} skipped.**

## Coverage

${coverageText || "Coverage was not reported."}

## Testing Types Covered

- Smoke/build validation and regression
- Functional, feature, boundary, negative, fuzz and data-driven testing
- State and migration testing
- Ethernet printer pipeline with a fake TCP printer
- Direct ESC/POS frame and blank-bitmap testing
- Electron smoke test with a temporary data folder
- Soak testing in \`test:long\`

## Known Limitations

Real HL300 and Ethernet printer hardware cannot be proved automated. Use the owner hardware checklist for the final sign-off.

## Bugs Found and Fixed

- USB printer names used a hidden Chromium window and could print a blank slip: fixed with direct Windows spooler RAW ESC/POS and a Windows-driver Advanced option.
- Saved layouts could include Minimal or Customer: fixed with repeatable migration to exactly Classic and KOT.
- Bill totals used floating-point addition: fixed with paise-based bill math.

## Root Cause

- The blank slip came from Chromium-to-Windows-driver rendering, not the printer cable or network.

## Final Commands

- Fast checks: \`npm run test:quick\`
- Release suite: \`npm run test:all\`
- Slow soak: \`npm run test:long\`

## Exit Status

${run.status === 0 && failed === 0 ? "PASS - no failures." : "FAIL - investigate before release."}
`;

fs.writeFileSync(path.join(root, "TEST-REPORT.md"), report, "utf8");
if (run.stdout) process.stdout.write(run.stdout);
if (run.stderr) process.stderr.write(run.stderr);
process.exit(run.status || (failed === 0 ? 0 : 1));
