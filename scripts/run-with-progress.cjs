const { spawn } = require("node:child_process");

const [command, ...args] = process.argv.slice(2);
if (!command) throw new Error("Provide a command to run.");

const child = spawn(command, args, {
  stdio: "inherit",
  shell: process.platform === "win32",
});
const startedAt = Date.now();
const progress = setInterval(() => {
  const minutes = Math.floor((Date.now() - startedAt) / 60_000);
  process.stdout.write(`Still running (${minutes} minute${minutes === 1 ? "" : "s"} elapsed).\n`);
}, 60_000);

child.on("error", (error) => {
  clearInterval(progress);
  throw error;
});
child.on("close", (code, signal) => {
  clearInterval(progress);
  if (signal) {
    process.stderr.write(`Command stopped by signal ${signal}.\n`);
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? 1;
  }
});
