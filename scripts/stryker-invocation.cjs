const path = require("node:path");

const getStrykerInvocation = (root) => ({
  command: process.execPath,
  args: [
    path.join(root, "node_modules", "@stryker-mutator", "core", "bin", "stryker.js"),
    "run",
    "stryker.config.mjs",
  ],
});

module.exports = { getStrykerInvocation };
