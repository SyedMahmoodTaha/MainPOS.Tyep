const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const executable = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(executable, ["run", "lint"], {
  cwd: root,
  encoding: "utf8",
  shell: process.platform === "win32",
});

fs.mkdirSync(path.join(root, "test-results"), { recursive: true });
fs.writeFileSync(
  path.join(root, "test-results", "static-analysis.json"),
  JSON.stringify({
    tool: "oxlint",
    passed: !result.error && result.status === 0,
    exitCode: result.status,
    error: result.error?.message || null,
    output: `${result.stdout || ""}${result.stderr || ""}`,
  }, null, 2),
  "utf8",
);
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) {
  console.error(`Could not start oxlint: ${result.error.message}`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
