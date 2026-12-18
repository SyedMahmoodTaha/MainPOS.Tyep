const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const resultDirectory = path.join(root, "test-results");
const readJson = (relativePath) => {
  const filePath = path.join(root, relativePath);
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};

const areaDefinitions = [
  ["A", "Bill math and data", ["tests/unit/bill-math.test.js"], true],
  ["B", "Bill layout rendering", ["tests/unit/layout-rendering.test.js"], true],
  ["C", "Print pipeline with fake printers", ["tests/unit/print-core.test.js", "tests/integration/print-pipeline.test.js"], false],
  ["D", "Button-flow state machine", ["tests/unit/button-flow.test.js"], true],
  ["E", "Settings migration", ["tests/unit/layout-migration.test.js", "tests/integration/layout-fuzz.test.js"], true],
  ["F", "Host/client sync", ["tests/unit/network-sync.test.js", "tests/integration/sync-snapshot.test.js"], false],
  ["G", "Auto-update", ["tests/integration/update-model.test.js"], false],
  ["H", "Security and input validation", ["tests/integration/security-fuzz.test.js"], false],
  ["I", "Data safety", ["tests/integration/data-safety.test.js"], false],
  ["J", "Soak and performance", ["tests/long/print-soak.test.js"], false],
  ["K", "Packaged-app smoke", [], true],
  ["L", "Real-hardware checklist", [], false],
  ["M", "Table fill-and-clear cycles", ["tests/integration/table-cycles.test.js"], false],
  ["N", "Black-box robot cashier", ["tests/integration/black-box-model.test.js"], true],
  ["O", "Test-design techniques", ["tests/integration/test-techniques.test.js"], false],
  ["P", "Negative, fuzz and destructive", ["tests/integration/fuzz-destructive.test.js"], false],
  ["Q", "Fault injection and recovery", ["tests/integration/chaos-recovery.test.js"], false],
  ["R", "Compatibility and conversion", ["tests/integration/compatibility.test.js"], false],
  ["S", "Localization, accessibility and usability", ["tests/integration/localization.test.js"], false],
  ["T", "Date and time", ["tests/integration/date-time.test.js"], false],
  ["U", "Baseline, regression and benchmark", ["tests/integration/baseline.test.js"], false],
  ["V", "Mutation, coverage and static analysis", [], true],
  ["W", "Concurrency, load and volume", ["tests/integration/concurrency.test.js"], false],
  ["X", "Pilot and acceptance testing", [], false],
  ["Y", "Test management and documentation", ["tests/integration/management.test.js", "tests/integration/workflow-permissions.test.js"], false],
];

const normalizeRelativePath = (fileName) => path.relative(root, fileName).replaceAll("\\", "/");
const vitestFiles = new Map();
for (const resultFile of ["test-results/vitest-fast.json", "test-results/vitest-long.json"]) {
  const report = readJson(resultFile);
  for (const testFile of report?.testResults || []) {
    const fileName = normalizeRelativePath(testFile.name);
    const counts = { tests: 0, passed: 0, failed: 0, skipped: 0 };
    for (const assertion of testFile.assertionResults || []) {
      counts.tests += 1;
      if (assertion.status === "passed") counts.passed += 1;
      else if (assertion.status === "failed") counts.failed += 1;
      else counts.skipped += 1;
    }
    vitestFiles.set(fileName, counts);
  }
}

const addCounts = (target, source) => {
  target.tests += source.tests;
  target.passed += source.passed;
  target.failed += source.failed;
  target.skipped += source.skipped;
};

const walkPlaywright = (suites, callback) => {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      for (const result of spec.tests || []) callback(suite.file || spec.file || "", spec.title || "", result);
    }
    walkPlaywright(suite.suites, callback);
  }
};

const playwrightReports = [readJson("test-results/playwright-installed.json")].filter(Boolean);
const playwrightCounts = new Map();
for (const letter of ["K", "N"]) playwrightCounts.set(letter, { tests: 0, passed: 0, failed: 0, skipped: 0 });
for (const report of playwrightReports) {
  walkPlaywright(report.suites, (fileName, title, result) => {
    const file = String(fileName).replaceAll("\\", "/");
    const area = file.includes("installed-cashier.spec") || title.includes("1000 cashier orders") ? "N"
      : file.includes("packaged-smoke.spec") ? "K"
        : null;
    if (!area) return;
    const counts = playwrightCounts.get(area);
    counts.tests += 1;
    if (result.status === "expected" || result.status === "passed") counts.passed += 1;
    else if (result.status === "skipped") counts.skipped += 1;
    else counts.failed += 1;
  });
}

const criticalFiles = [
  ["Bill math", "src/utils/billMath.js"],
  ["Print builder", "electron/print-core.cjs"],
  ["Button flow", "src/utils/buttonFlow.js"],
  ["Settings migration", "src/utils/billTemplates.js"],
  ["Host/client sync", "src/utils/networkSync.js"],
];
const metric = (counters) => {
  const total = Object.keys(counters || {}).length;
  const hit = Object.values(counters || {}).filter((count) => count > 0).length;
  return { hit, total, percent: total ? hit * 100 / total : 0 };
};
const lineMetric = (file) => {
  const lines = new Map();
  for (const [statementId, location] of Object.entries(file?.statementMap || {})) {
    const lineNumber = location.start.line;
    const statementHit = file.s?.[statementId] > 0;
    lines.set(lineNumber, (lines.get(lineNumber) ?? true) && statementHit);
  }
  return metric(Object.fromEntries(lines));
};
const coverage = readJson("coverage/coverage-final.json");
const coverageByPath = new Map(Object.entries(coverage || {}).map(([fileName, item]) => [
  normalizeRelativePath(fileName),
  item,
]));
const criticalCoverage = criticalFiles.map(([label, fileName]) => {
  const file = coverageByPath.get(fileName);
  return {
    label,
    fileName,
    line: lineMetric(file),
    branch: metric(Object.fromEntries(Object.values(file?.b || {}).flatMap((values, index) =>
      values.map((value, branchIndex) => [`${index}-${branchIndex}`, value])))),
    statement: metric(file?.s),
    function: metric(file?.f),
  };
});

const mutationSummary = readJson("reports/mutation/summary.json");
const ownerSignoffs = readJson("OWNER-SIGNOFF.json") || {};
const ownerSignoffComplete = (letter) => {
  const signoff = ownerSignoffs[letter];
  return signoff?.status === "DONE"
    && typeof signoff.completedBy === "string" && signoff.completedBy.trim().length > 0
    && typeof signoff.completedAt === "string" && signoff.completedAt.trim().length > 0
    && typeof signoff.evidence === "string" && signoff.evidence.trim().length > 0;
};
const requiredMutationTargets = ["billMath", "printCore", "buttonFlow", "billTemplates", "networkSync"];
const mutationTargets = mutationSummary?.targets || [];
const mutationRunComplete = requiredMutationTargets.every((target) => mutationTargets.includes(target))
  && requiredMutationTargets.length === mutationTargets.length;
const mutationScore = mutationRunComplete ? Number(mutationSummary?.mutationScore) : Number.NaN;
const mutationSurvivors = mutationRunComplete ? mutationSummary?.survivors || [] : [];
const mutationTargetMetrics = mutationRunComplete ? mutationSummary?.targetMetrics || [] : [];
const mutationTimeouts = mutationRunComplete ? mutationSummary?.timeouts || [] : [];
const survivorExplanationsComplete = mutationSurvivors.every((mutant) =>
  typeof mutant.explanation === "string" && mutant.explanation.trim().length > 0);

const coverageGate = criticalCoverage.length === criticalFiles.length
  && criticalCoverage.every((file) => file.branch.total > 0 && file.branch.percent >= 90);
const mutationGate = Number.isFinite(mutationScore)
  && mutationScore >= 80
  && mutationSummary?.runtimeError === 0
  && mutationSummary?.noCoverage === 0
  && mutationTargetMetrics.length === requiredMutationTargets.length
  && mutationTargetMetrics.every((target) => target.mutationScore >= 80)
  && survivorExplanationsComplete
  && mutationTimeouts.every((mutant) => mutant.explanation?.trim().length > 0);
const staticAnalysisPassed = readJson("test-results/static-analysis.json")?.passed === true;
const vCounts = {
  tests: 3,
  passed: Number(coverageGate) + Number(mutationGate) + Number(staticAnalysisPassed),
  failed: Number(!coverageGate) + Number(mutationRunComplete && !mutationGate) + Number(!staticAnalysisPassed),
  skipped: Number(!mutationRunComplete),
};

const generatedCounts = new Map();
const generatedDirectory = path.join(resultDirectory, "generated-cases");
if (fs.existsSync(generatedDirectory)) {
  for (const fileName of fs.readdirSync(generatedDirectory).filter((name) => name.endsWith(".json"))) {
    const entry = JSON.parse(fs.readFileSync(path.join(generatedDirectory, fileName), "utf8"));
    if (!/^[A-Y]$/.test(entry.area) || !Number.isSafeInteger(entry.count) || entry.count < 0) {
      throw new Error(`Invalid generated-case record: ${fileName}`);
    }
    generatedCounts.set(entry.area, (generatedCounts.get(entry.area) || 0) + entry.count);
  }
}
const robotResults = readJson("test-results/robot-cashier-result.json");
if (Number.isSafeInteger(robotResults?.completedTransactions) && robotResults.completedTransactions >= 0) {
  generatedCounts.set("N", robotResults.completedTransactions);
}

const rows = areaDefinitions.map(([letter, name, testFiles, fullScopeEvidence]) => {
  const counts = { tests: 0, passed: 0, failed: 0, skipped: 0 };
  if (letter === "K" || letter === "N") {
    addCounts(counts, playwrightCounts.get(letter));
    if (letter === "N") {
      for (const fileName of testFiles) {
        const fileCounts = vitestFiles.get(fileName);
        if (fileCounts) addCounts(counts, fileCounts);
      }
    }
  } else if (letter === "V") Object.assign(counts, vCounts);
  else {
    for (const fileName of testFiles) {
      const fileCounts = vitestFiles.get(fileName);
      if (fileCounts) addCounts(counts, fileCounts);
    }
  }
  const ownerRequired = letter === "L" || letter === "X";
  const evidenceRan = counts.tests > 0 && counts.skipped === 0;
  const evidencePassed = counts.failed === 0 && evidenceRan;
  const packagedEvidenceRan = letter !== "K" && letter !== "N"
    || playwrightCounts.get(letter).tests > 0 && playwrightCounts.get(letter).skipped === 0;
  let status = "NOT RUN";
  if (ownerRequired) status = ownerSignoffComplete(letter) ? "DONE" : "OWNER ACTION REQUIRED";
  else if (evidencePassed && packagedEvidenceRan && fullScopeEvidence) status = "DONE";
  return { letter, name, ...counts, generated: generatedCounts.get(letter) || 0, status, fullScopeEvidence };
});

const notDone = rows.filter((row) => row.status !== "DONE" && row.status !== "OWNER ACTION REQUIRED");
const reportCanPass = notDone.length === 0 && rows.every((row) => row.failed === 0);
const ownerSignoffsComplete = ownerSignoffComplete("L") && ownerSignoffComplete("X");
const releaseEligible = reportCanPass && ownerSignoffsComplete;
const overall = reportCanPass ? "PASS" : "INCOMPLETE";
const totals = rows.reduce((sum, row) => {
  sum.tests += row.tests;
  sum.passed += row.passed;
  sum.failed += row.failed;
  sum.skipped += row.skipped;
  sum.generated += row.generated;
  return sum;
}, { tests: 0, passed: 0, failed: 0, skipped: 0, generated: 0 });

const pct = (value) => value.total ? `${value.percent.toFixed(2)}% (${value.hit}/${value.total})` : "NOT MEASURED";
const areaTable = rows.map((row) =>
  `| ${row.letter}. ${row.name} | ${row.tests} | ${row.passed} | ${row.failed} | ${row.skipped} | ${row.generated} | ${row.status} |`,
).join("\n");
const coverageTable = criticalCoverage.map((file) =>
  `| ${file.label} | \`${file.fileName}\` | ${pct(file.line)} | ${pct(file.branch)} | ${pct(file.function)} |`,
).join("\n");
const mutationTargetTable = mutationTargetMetrics.map((target) =>
  `| ${target.target} | ${target.sources.map((source) => `\`${source}\``).join(", ")} | ${target.mutationScore.toFixed(2)}% | ${target.killed} | ${target.survived} | ${target.timeout} | ${target.runtimeError} | ${target.noCoverage} |`,
).join("\n");
const failedAreas = rows.filter((row) => row.failed > 0);
const knownNotRun = rows.filter((row) => row.status === "NOT RUN");
const survivorsText = mutationSurvivors.length
  ? mutationSurvivors.map((mutant) =>
    `- ${mutant.target ? `${mutant.target}: ` : ""}\`${mutant.fileName}:${mutant.line}\` — ${mutant.mutator} replacement \`${mutant.replacement}\`; ${mutant.explanation || "UNEXPLAINED SURVIVOR — area V is not complete."}`,
  ).join("\n")
  : mutationSummary ? "- No surviving mutants were listed by the Stryker summary."
    : "- Mutation results are not available.";

const report = `# Tyep POS Test Report

## Area Results

| Area | Tests | Passed | Failed | Skipped | Generated examples / transactions | Status |
|---|---:|---:|---:|---:|---:|---|
${areaTable}

**Overall:** ${overall}.

**Totals:** ${totals.tests} tests, ${totals.passed} passed, ${totals.failed} failed, ${totals.skipped} skipped; ${totals.generated} recorded generated examples/transactions.

**Areas not complete:** ${knownNotRun.length ? knownNotRun.map((row) => `${row.letter} ${row.name}`).join(", ") : "none"}.

${failedAreas.length ? `**Areas with failures:** ${failedAreas.map((row) => `${row.letter} ${row.name} (${row.failed})`).join(", ")}.` : ""}

## Critical-File Coverage

| Critical file | Source | Lines | Branches | Functions |
|---|---|---:|---:|---:|
${coverageTable}

**Area V coverage gate:** ${coverageGate ? "PASS" : "FAIL"} (each listed file must have at least 90% branch coverage).
**Area V mutation gate:** ${mutationGate ? "PASS" : mutationRunComplete ? "FAIL" : "NOT RUN"} (${Number.isFinite(mutationScore) ? `${mutationScore.toFixed(2)}%` : "no complete score"}; required >= 80%).
**Per-target mutation results:** ${mutationRunComplete ? "all five targets are present" : `partial run only (${mutationTargets.join(", ") || "no targets"}); this is not a full mutation gate`}.
**Survivor explanation gate:** ${survivorExplanationsComplete ? "PASS" : "FAIL"}.
**Area V static-analysis gate:** ${staticAnalysisPassed ? "PASS" : "FAIL"} (oxlint must run successfully).

| Mutation target | Mutated source scope | Score | Killed | Survived | Timed out | Runtime errors | Uncovered |
|---|---|---:|---:|---:|---:|---:|---:|
${mutationTargetTable || `| ${mutationTargets.length ? `Partial run: ${mutationTargets.join(", ")}` : "No complete mutation run"} | — | NOT RUN | 0 | 0 | 0 | 0 | 0 |`}

## Mutation Survivors

${mutationRunComplete ? survivorsText : `- Partial mutation results are not used as a release result. Targets recorded in the latest partial run: ${mutationTargets.join(", ") || "none"}.`}

## Mutation Timeouts

${mutationRunComplete && mutationTimeouts.length
  ? mutationTimeouts.map((mutant) =>
    `- \`${mutant.fileName}:${mutant.line}\` — ${mutant.mutator} replacement \`${mutant.replacement}\`; ${mutant.explanation || "UNEXPLAINED TIMEOUT — area V is not complete."}`,
  ).join("\n")
  : "- No timed-out mutants."}

## Owner Sign-off

- **L — ${ownerSignoffComplete("L") ? "DONE" : "OWNER ACTION REQUIRED"}:** complete the real HL300 hardware checklist and record the owner, date, and evidence in \`OWNER-SIGNOFF.json\`.
- **X — ${ownerSignoffComplete("X") ? "DONE" : "OWNER ACTION REQUIRED"}:** complete the pilot/UAT acceptance sheet and record the owner, date, and evidence in \`OWNER-SIGNOFF.json\`.
- **Release state:** ${releaseEligible ? "OWNER SIGN-OFF COMPLETE; automated release gate may proceed." : "NOT RELEASED until the owner completes L and X and reports the real HL300 result."}

## Evidence Notes

- Vitest row counts are individual test cases read from emitted Vitest JSON files; generated property iterations are counted separately from test cases.
- K and N counts come from Playwright JSON. K/N are complete only when their actual installed-app specs run and pass.
- Line coverage uses unique executable source lines identified by Istanbul statement locations; all statements beginning on a line must be hit for that line to count as covered.
- Stryker's standard mutation score excludes timed-out mutants; each timeout is listed separately with the regression that detects its nontermination.
- Areas B, C, D, F, G, H, I, J, M, O, P, Q, R, S, T, U, W, and Y currently have model or limited automated evidence only; they remain NOT RUN for the full requested acceptance scope.
- Mutation and coverage percentages are computed from the checked-in source files and local generated reports, not estimates.

## Exit Status

${reportCanPass
  ? (releaseEligible ? "PASS — automated technical gates and owner sign-offs are complete."
    : "PASS for automated technical gates only. NOT RELEASED until the owner completes L and X.")
  : "INCOMPLETE — no release. Do not tag or publish."}
`;

fs.mkdirSync(resultDirectory, { recursive: true });
fs.writeFileSync(path.join(root, "TEST-REPORT.md"), report, "utf8");
process.stdout.write(report);
if (failedAreas.length || !mutationGate || !staticAnalysisPassed) process.exitCode = 1;
