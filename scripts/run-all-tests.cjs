const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const resultsDirectory = path.join(root, "test-results");
const runDirectory = path.join(resultsDirectory, "run-all");
const summaryPath = path.join(resultsDirectory, "run-all-summary.json");
const areas = [
  { area: "Static analysis", command: ["run", "test:static"] },
  { area: "Production build", command: ["run", "build"] },
  { area: "Unit and integration", command: ["run", "test:quick"], report: "vitest-fast.json" },
  { area: "Coverage", command: ["run", "test:coverage"], report: "vitest-coverage.json" },
  { area: "Installed-app smoke and cashier robot", command: ["run", "test:e2e"], report: "playwright-installed.json" },
  { area: "Mutation", command: ["run", "test:mutation"] },
  { area: "Long and soak", command: ["run", "test:long"], report: "vitest-long.json" },
  { area: "Consolidated reports", command: ["run", "test:report"] },
];

const safeName = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const normalizeFile = (file) => String(file || "Unknown file").replaceAll("\\", "/").replace(`${root.replaceAll("\\", "/")}/`, "");
const readJson = (filePath) => {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
};

const extractFailures = (area, reportPath) => {
  if (!reportPath) return [];
  const report = readJson(reportPath);
  if (!report) return [];
  if (Array.isArray(report.testResults)) {
    return report.testResults.flatMap((file) => (file.assertionResults || [])
      .filter((assertion) => assertion.status === "failed")
      .map((assertion) => ({
        area,
        name: assertion.fullName || assertion.title || "Unnamed test",
        file: normalizeFile(file.name),
        error: (assertion.failureMessages || []).join("\n").trim() || "Test failed without an error message.",
      })));
  }
  const failures = [];
  const visit = (suites) => {
    for (const suite of suites || []) {
      for (const spec of suite.specs || []) {
        for (const test of spec.tests || []) {
          for (const attempt of test.results || []) {
            if (attempt.status === "failed" || attempt.status === "timedOut") {
              failures.push({
                area,
                name: [suite.title, spec.title, test.title].filter(Boolean).join(" › "),
                file: normalizeFile(spec.file || suite.file),
                error: (attempt.errors || []).map((error) => error.message || JSON.stringify(error)).join("\n").trim()
                  || `Test ${attempt.status}.`,
              });
            }
          }
        }
      }
      visit(suite.suites);
    }
  };
  visit(report.suites);
  return failures;
};

const runCommand = (area, command, outputPath) => new Promise((resolve) => {
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const output = fs.createWriteStream(outputPath, { flags: "w" });
  const executable = process.platform === "win32" ? "npm.cmd" : "npm";
  const child = spawn(executable, command, {
    cwd: root,
    env: {
      ...process.env,
      ...(area === "Installed-app smoke and cashier robot"
        ? { PLAYWRIGHT_JSON_OUTPUT_NAME: "test-results/playwright-installed.json" }
        : {}),
    },
    shell: process.platform === "win32",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => {
    output.write(chunk);
    process.stdout.write(chunk);
  });
  child.stderr.on("data", (chunk) => {
    output.write(chunk);
    process.stderr.write(chunk);
  });
  child.on("error", (error) => {
    output.end();
    resolve({
      area,
      command: `npm ${command.join(" ")}`,
      exitCode: 1,
      durationMs: Date.now() - started,
      startedAt,
      error: error.message,
      outputFile: path.relative(root, outputPath),
    });
  });
  child.on("close", (code, signal) => {
    output.end();
    resolve({
      area,
      command: `npm ${command.join(" ")}`,
      exitCode: code ?? 1,
      signal: signal || null,
      durationMs: Date.now() - started,
      startedAt,
      outputFile: path.relative(root, outputPath),
    });
  });
});

async function main() {
  fs.mkdirSync(resultsDirectory, { recursive: true });
  fs.rmSync(runDirectory, { recursive: true, force: true });
  fs.mkdirSync(runDirectory, { recursive: true });
  for (const file of ["vitest-fast.json", "vitest-coverage.json", "vitest-long.json", "playwright-installed.json"]) {
    fs.rmSync(path.join(resultsDirectory, file), { force: true });
  }

  const results = [];
  for (const [index, entry] of areas.entries()) {
    const outputPath = path.join(runDirectory, `${String(index + 1).padStart(2, "0")}-${safeName(entry.area)}.log`);
    process.stdout.write(`\n=== ${entry.area} ===\n`);
    const result = await runCommand(entry.area, entry.command, outputPath);
    const reportPath = entry.report ? path.join(resultsDirectory, entry.report) : null;
    result.testFailures = extractFailures(entry.area, reportPath);
    if (result.exitCode !== 0 && result.testFailures.length === 0) {
      result.testFailures.push({
        area: entry.area,
        name: `${entry.command.join(" ")} (command failed)`,
        file: entry.report ? normalizeFile(entry.report) : "Command output",
        error: result.error || `Command exited with code ${result.exitCode}${result.signal ? ` (${result.signal})` : ""}.`,
      });
    }
    results.push(result);
    fs.writeFileSync(summaryPath, JSON.stringify({
      startedAt: results[0]?.startedAt,
      completedAt: new Date().toISOString(),
      areas: results,
      failedTests: results.flatMap((item) => item.testFailures),
    }, null, 2), "utf8");
    process.stdout.write(`\n${entry.area}: ${result.exitCode === 0 ? "finished successfully" : `finished with exit code ${result.exitCode}`} (${result.durationMs} ms)\n`);
  }
  process.stdout.write(`\nAll areas finished. Results: ${path.relative(root, summaryPath)}\n`);
}

main().catch((error) => {
  fs.mkdirSync(resultsDirectory, { recursive: true });
  fs.writeFileSync(summaryPath, JSON.stringify({
    completedAt: new Date().toISOString(),
    runnerError: error.message,
    areas: [],
    failedTests: [{ area: "Test runner", name: "Test runner failure", file: "scripts/run-all-tests.cjs", error: error.stack || error.message }],
  }, null, 2), "utf8");
  console.error(`Test runner failed after writing its results: ${error.stack || error.message}`);
  process.exitCode = 0;
});
