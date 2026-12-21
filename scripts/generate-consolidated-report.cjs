const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const resultsDirectory = path.join(root, "test-results");
const areaDefinitions = [
  ["A", "Bill math and data", ["tests/unit/bill-math.test.js"]],
  ["B", "Bill layout rendering", ["tests/unit/layout-rendering.test.js"]],
  ["C", "Print pipeline with fake printers", ["tests/unit/print-core.test.js", "tests/integration/print-pipeline.test.js"]],
  ["D", "Button-flow state machine", ["tests/unit/button-flow.test.js"]],
  ["E", "Settings migration", ["tests/unit/layout-migration.test.js", "tests/integration/layout-fuzz.test.js"]],
  ["F", "Host/client sync", ["tests/unit/network-sync.test.js", "tests/integration/sync-snapshot.test.js"]],
  ["G", "Auto-update", ["tests/integration/update-model.test.js"]],
  ["H", "Security and input validation", ["tests/integration/security-fuzz.test.js"]],
  ["I", "Data safety", ["tests/integration/data-safety.test.js"]],
  ["J", "Soak and performance", ["tests/long/print-soak.test.js"]],
  ["K", "Installed-app startup smoke", ["tests/e2e/packaged-smoke.spec.js"]],
  ["L", "Real-hardware checklist", []],
  ["M", "Table fill-and-clear cycles", ["tests/integration/table-cycles.test.js"]],
  ["N", "Black-box robot cashier", ["tests/integration/black-box-model.test.js", "tests/e2e/installed-cashier.spec.js"]],
  ["O", "Test-design techniques", ["tests/integration/test-techniques.test.js"]],
  ["P", "Negative, fuzz and destructive", ["tests/integration/fuzz-destructive.test.js"]],
  ["Q", "Fault injection and recovery", ["tests/integration/chaos-recovery.test.js"]],
  ["R", "Compatibility and conversion", ["tests/integration/compatibility.test.js"]],
  ["S", "Localization, accessibility and usability", ["tests/integration/localization.test.js"]],
  ["T", "Date and time", ["tests/integration/date-time.test.js"]],
  ["U", "Baseline, regression and benchmark", ["tests/integration/baseline.test.js"]],
  ["V", "Mutation, coverage and static analysis", []],
  ["W", "Concurrency, load and volume", ["tests/integration/concurrency.test.js"]],
  ["X", "Pilot and acceptance testing", []],
  ["Y", "Test management and documentation", ["tests/integration/management.test.js", "tests/integration/workflow-permissions.test.js"]],
];
const readJson = (relativePath) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
  } catch {
    return null;
  }
};
const normalizeFile = (fileName) => path.relative(root, fileName).replaceAll("\\", "/");
const testCases = new Map();
const addCase = (testCase) => {
  const key = `${testCase.file}\u0000${testCase.name}`;
  const current = testCases.get(key);
  if (!current || (testCase.status === "failed" && current.status !== "failed")) {
    testCases.set(key, testCase);
  }
};
const vitestReports = [
  "test-results/vitest-fast.json",
  "test-results/vitest-coverage.json",
  "test-results/vitest-long.json",
];
for (const reportPath of vitestReports) {
  const report = readJson(reportPath);
  for (const file of report?.testResults || []) {
    for (const assertion of file.assertionResults || []) {
      const failed = assertion.status === "failed";
      addCase({
        file: normalizeFile(file.name),
        name: assertion.fullName || assertion.title || "Unnamed test",
        status: failed ? "failed" : assertion.status === "passed" ? "passed" : "skipped",
        error: failed
          ? (assertion.failureMessages || []).join("\n").trim() || "Test failed without an error message."
          : assertion.status === "pending" ? (assertion.failureMessages || []).join("\n").trim() || "Test was marked pending."
            : "",
      });
    }
  }
}

const playwrightReports = [
  "test-results/playwright-smoke.json",
  "test-results/playwright-cashier.json",
  "test-results/playwright-installed.json",
];
const visitPlaywright = (suites, callback) => {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      for (const item of spec.tests || []) callback(spec, item);
    }
    visitPlaywright(suite.suites, callback);
  }
};
for (const reportPath of playwrightReports) {
  const report = readJson(reportPath);
  visitPlaywright(report?.suites, (spec, item) => {
    const attempts = item.results || [];
    const failedAttempt = attempts.find((attempt) => attempt.status === "failed" || attempt.status === "timedOut");
    const skipped = item.status === "skipped";
    addCase({
      file: normalizeFile(spec.file || "Unknown file"),
      name: item.title || spec.title || "Unnamed Playwright test",
      status: failedAttempt || item.status === "unexpected" ? "failed" : skipped ? "skipped" : "passed",
      error: failedAttempt?.errors?.map((error) => error.message || JSON.stringify(error)).join("\n").trim()
        || (item.status === "unexpected" ? "Playwright reported an unexpected failure." : ""),
    });
  });
}

const casesByFile = new Map();
for (const item of testCases.values()) {
  const list = casesByFile.get(item.file) || [];
  list.push(item);
  casesByFile.set(item.file, list);
}
const areaRows = areaDefinitions.map(([letter, name, testFiles]) => {
  const counts = { ran: 0, passed: 0, failed: 0, skipped: 0 };
  const missing = [];
  if (letter === "V") {
    const staticResults = readJson("test-results/static-analysis.json");
    const coverageResults = readJson("coverage/coverage-final.json");
    const mutationResults = readJson("reports/mutation/summary.json");
    const checks = [
      ["Static analysis", staticResults, staticResults?.passed === true],
      ["Coverage report", coverageResults, Boolean(coverageResults)],
      ["Mutation report", mutationResults, Boolean(mutationResults)],
    ];
    for (const [label, result, passed] of checks) {
      if (!result) {
        counts.skipped += 1;
        missing.push(`${label} (no result file; NOT RUN)`);
      } else {
        counts.ran += 1;
        if (passed) counts.passed += 1;
        else counts.failed += 1;
      }
    }
  }
  for (const fileName of letter === "V" ? [] : testFiles) {
    const fileCases = casesByFile.get(fileName) || [];
    if (!fs.existsSync(path.join(root, fileName))) {
      counts.skipped += 1;
      missing.push(`${fileName} (file not present)`);
      continue;
    }
    if (!fileCases.length) {
      counts.skipped += 1;
      missing.push(`${fileName} (no result file; NOT RUN)`);
      continue;
    }
    for (const item of fileCases) {
      counts.ran += 1;
      if (item.status === "passed") counts.passed += 1;
      else if (item.status === "failed") counts.failed += 1;
      else counts.skipped += 1;
    }
  }
  const manual = letter === "L" || letter === "X";
  const status = manual ? "OWNER ACTION REQUIRED"
    : counts.failed ? "FAILED"
      : counts.ran && !counts.skipped ? "PASS"
        : counts.ran ? "PARTIAL"
          : "NOT RUN";
  return { letter, name, ...counts, status, missing };
});

const failures = [...testCases.values()].filter((item) => item.status === "failed");
const total = areaRows.reduce((sum, row) => ({
  ran: sum.ran + row.ran,
  passed: sum.passed + row.passed,
  failed: sum.failed + row.failed,
  skipped: sum.skipped + row.skipped,
}), { ran: 0, passed: 0, failed: 0, skipped: 0 });
const totalFailures = Math.max(total.failed, failures.length);
const overall = totalFailures > 0
  ? `PASS WITH KNOWN FAILURES (${totalFailures} failed)`
  : total.skipped > 0 || areaRows.some((row) => row.status === "OWNER ACTION REQUIRED" || row.status === "NOT RUN")
    ? "FAILED"
    : "PASS";

const rowsTable = areaRows.map((row) =>
  `| ${row.letter}. ${row.name} | ${row.ran} | ${row.passed} | ${row.failed} | ${row.skipped} | ${row.status}${row.missing.length ? ` — ${row.missing.join("; ")}` : ""} |`,
).join("\n");
const commandSummary = readJson("test-results/run-all-summary.json");
const runnerFailures = (commandSummary?.areas || []).filter((item) => item.exitCode !== 0).map((item) => ({
  file: item.outputFile || "scripts/run-all-tests.cjs",
  name: `${item.area} command`,
  error: item.error || `Command exited with code ${item.exitCode}.`,
  status: "failed",
}));
const allFailures = [...failures, ...runnerFailures];
const workflowRows = (commandSummary?.areas || []).map((item) =>
  `| ${item.area} | ${item.exitCode === 0 ? "PASS" : "FAILED"} | ${item.durationMs} ms | \`${item.outputFile || "not recorded"}\` |`,
).join("\n");
const skippedRows = areaRows.filter((row) => row.status === "NOT RUN" || row.status === "PARTIAL" || row.missing.length)
  .flatMap((row) => row.missing.map((reason) => `- **${row.letter} ${row.name}:** ${reason}`));
for (const row of areaRows.filter((item) => item.status === "OWNER ACTION REQUIRED")) {
  skippedRows.push(`- **${row.letter} ${row.name}:** Owner must complete real hardware/pilot validation; automation cannot perform it.`);
}

const report = `# Tyep POS Test Report

## Test areas

| Area | Ran | Passed | Failed | Skipped | Status / skip reason |
|---|---:|---:|---:|---:|---|
${rowsTable}

**Overall:** ${overall}
**Totals:** ${total.ran} ran, ${total.passed} passed, ${total.failed} failed, ${total.skipped} skipped.

## Failures

| Test name | Area | Error | File |
|---|---|---|---|
${allFailures.length
  ? allFailures.map((item) => {
    const areaName = item.file.includes("packaged-smoke") ? "Installed-app startup smoke"
      : item.file.includes("installed-cashier") ? "Black-box robot cashier"
        : areaDefinitions.find(([, , files]) => files.includes(item.file))?.[1] || item.area || "Test suite";
    return `| ${item.name.replaceAll("|", "\\|")} | ${areaName} | ${item.error.replaceAll("|", "\\|").replaceAll("\n", "<br>")} | \`${item.file}\` |`;
  }).join("\n")
  : "| None recorded | — | No failing test result was recorded. | — |"}

## Runner areas

| Area | Command result | Duration | Output |
|---|---|---:|---|
${workflowRows || "| No consolidated runner summary available | NOT RUN | — | — |"}

## Skipped / incomplete areas

${skippedRows.length ? skippedRows.join("\n") : "- None."}
`;

const impactRows = allFailures.length
  ? allFailures.map((item) => {
    const areaName = areaDefinitions.find(([, , files]) => files.includes(item.file))?.[1]
      || (item.file.includes("packaged-smoke") ? "Installed-app startup smoke" : item.file.includes("installed-cashier") ? "Black-box robot cashier" : "Test suite");
    const impact = item.file.includes("packaged-smoke")
      ? "The installed app did not pass its startup/login-window check. Do not release this installer."
      : item.file.includes("installed-cashier")
        ? "The cashier automation could not complete its order flow. The installed app may open, but confirm a sale and print by hand."
        : "This behavior was not verified. Manually check the related screen before relying on it; the test alone does not show saved data was changed.";
    return `| ${item.name.replaceAll("|", "\\|")} | ${areaName} | ${item.error.replaceAll("|", "\\|").replaceAll("\n", "<br>")} | \`${item.file}\` | ${impact} |`;
  }).join("\n")
  : "| None recorded | — | No failing test result was recorded. | — | No test-reported cashier problem. |";
const knownIssues = `# Known issues and incomplete work

Generated: ${new Date().toISOString()}

**Failing test count:** ${totalFailures}
**Overall status:** ${overall}

## Area summary

| Area | Ran | Passed | Failed | Skipped | Status / reason |
|---|---:|---:|---:|---:|---|
${rowsTable}

## Failed tests and user-visible impact

| Test name | Area | Error | File | What this means for a cashier |
|---|---|---|---|---|
${impactRows}

## Known user-visible problems

- At 100% Windows display scaling, printed bills can be oversized; print size can also vary between computers with different scaling.
- The current KOT print layout does not match the preview. Both printing issues remain for a follow-up fix and are not included in 2.4.2.

## Not done yet

- Structured \`{ ok: false, error, code }\` results and consistent logging are not implemented in every IPC handler or host/client endpoint; established data APIs remain unchanged.
- Retry/cancel safety has not been audited and added to every money-critical save, bill/KOT numbering, totals, settling, printing, sync, backup and restore path.
- Bill-image ink self-check has not been verified across supported printer hardware.
- Physical printer checks and owner pilot/UAT sign-off require the owner and are not simulated by automation.
- Direct raw printing, row limits, logo rendering, thin-client behavior and number authority have not been comprehensively revalidated for this release; retain existing settings and manually verify before relying on them.
`;

fs.mkdirSync(resultsDirectory, { recursive: true });
fs.writeFileSync(path.join(root, "TEST-REPORT.md"), report, "utf8");
fs.writeFileSync(path.join(root, "KNOWN-ISSUES.md"), knownIssues, "utf8");
process.stdout.write(report);
process.stdout.write(`\nKnown issues written to ${path.join(root, "KNOWN-ISSUES.md")}.\n`);
