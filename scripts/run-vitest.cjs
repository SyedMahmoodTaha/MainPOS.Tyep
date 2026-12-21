const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const outputIndex = args.findIndex((argument) => argument.startsWith("--output-file="));
const outputFile = outputIndex >= 0
  ? args.splice(outputIndex, 1)[0].slice("--output-file=".length)
  : null;
const coverage = args.includes("--coverage");
if (coverage) args.splice(args.indexOf("--coverage"), 1);

fs.mkdirSync(path.join(root, "test-results"), { recursive: true });
const vitestArgs = [
  path.join(root, "node_modules", "vitest", "vitest.mjs"),
  "run",
  ...args,
  "--bail=0",
  "--reporter=default",
  "--reporter=json",
];
if (outputFile) vitestArgs.push(`--outputFile=${outputFile}`);
if (coverage) vitestArgs.push("--coverage");

const result = spawnSync(process.execPath, vitestArgs, {
  cwd: root,
  stdio: "inherit",
  shell: false,
});
if (result.error) {
  console.error(`Could not start Vitest: ${result.error.message}`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
