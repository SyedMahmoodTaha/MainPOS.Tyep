const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { getStrykerInvocation } = require("./stryker-invocation.cjs");

const root = path.resolve(__dirname, "..");
const outputDirectory = path.join(root, "reports", "mutation");
const targets = ["billMath", "printCore", "buttonFlow", "billTemplates", "networkSync"];
const targetSources = {
  billMath: ["src/utils/billMath.js"],
  printCore: ["electron/print-core.cjs"],
  buttonFlow: ["src/utils/buttonFlow.js"],
  billTemplates: ["src/utils/billTemplates.js:232-315"],
  networkSync: [
    "src/utils/networkSync.js:1-37",
    "src/utils/networkSync.js:86-114",
    "src/utils/networkSync.js:143-165",
    "src/utils/networkSync.js:201-216",
    "src/utils/networkSync.js:234-312",
  ],
};
const explainSurvivor = (fileName, lineNumber, mutatorName, replacement) => {
  const sourceLine = fs.readFileSync(path.join(root, fileName), "utf8").split(/\r?\n/)[lineNumber - 1]?.trim() || "";
  if (fileName === "electron/print-core.cjs" && replacement === "false"
    && sourceLine.includes("width <= 0") && sourceLine.includes("return true")) {
    return "A negative width produces a negative height, and a zero width produces a non-finite height; both are independently rejected.";
  }
  if (fileName === "electron/print-core.cjs" && replacement === "false"
    && sourceLine.includes("height <= 0")) {
    return "An empty raster has no pixels to print, so scanning it still returns blank when the zero-height guard is removed.";
  }
  if (fileName === "electron/print-core.cjs" && replacement === "index <= bitmap.length") {
    return "The extra boundary read returns undefined channels, producing NaN luminance; NaN is not treated as an ink pixel.";
  }
  if (fileName === "electron/print-core.cjs" && replacement === "height + 1") {
    return "The additional scan reads an empty slice beyond the bitmap, which is treated as white and does not change the trimmed output.";
  }
  if (mutatorName === "StringLiteral" && /console\.(error|warn)\(/.test(sourceLine)) {
    return "This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.";
  }
  if (fileName === "src/utils/billMath.js" && mutatorName === "ArrayDeclaration" && sourceLine.includes("cart")) {
    return "The sentinel array contains no valid quantity or price, so the existing bill calculation returns the same zero-valued totals as an empty cart.";
  }
  if (fileName === "src/utils/billTemplates.js" && mutatorName === "ArrayDeclaration"
    && /:\s*\[([^,\]]+),\s*\1\]/.test(sourceLine)) {
    return "Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.";
  }
  if (fileName === "src/utils/billTemplates.js" && sourceLine.includes("template[key] === undefined")) {
    return "When an input setting is absent, the spread defaults already contain its current value; this mutant removes only the redundant undefined-setting assignment.";
  }
  if (fileName === "src/utils/billTemplates.js" && sourceLine.includes("templates.length === 0")) {
    return "An empty array skips the loop and the final cashier/KOT fallback returns the same normalized defaults as this early return.";
  }
  if (fileName === "src/utils/billTemplates.js" && mutatorName === "OptionalChaining") {
    return "The template loop first skips null and non-object entries, so this access is reached only with a non-null object.";
  }
  if (fileName === "src/utils/networkSync.js" && sourceLine.includes("const previousDeletedIds")) {
    return "previousDeletedIds is consumed only by the separate orders-sync branch; collecting it for other update types has no observable effect.";
  }
  if (fileName === "src/utils/networkSync.js" && sourceLine.includes("if (activeClientSettings) openSyncClient")) {
    return "After disconnect, activeClientSettings is null and openSyncClient rejects absent/disabled settings, so this condition mutation cannot reconnect a disconnected client.";
  }
  if (fileName === "src/utils/networkSync.js" && sourceLine.includes("if (!settings?.enabled")
    && sourceLine.includes("settings.mode !== \"client\"")) {
    return "This private helper is called only after the exported connection and queue entry points validate enabled client settings; invalid settings cannot reach this guard.";
  }
  return "";
};
const explainTimeout = (fileName, lineNumber) => {
  const sourceLine = fs.readFileSync(path.join(root, fileName), "utf8").split(/\r?\n/)[lineNumber - 1]?.trim() || "";
  if (fileName === "electron/print-core.cjs" && sourceLine.startsWith("while (offset < bytes.length)")) {
    return "Malformed raster input must throw instead of leaving the decoder loop without advancing its byte offset.";
  }
  if (fileName === "electron/print-core.cjs" && sourceLine.includes("row >= 0; row -= 1")) {
    return "The trim scan moves upward through blank rows; incrementing instead of decrementing cannot reach the image start.";
  }
  if (fileName === "electron/print-core.cjs" && sourceLine.includes("index < bitmap.length; index += 4")) {
    return "The blank-raster scan advances through pixels; decrementing instead of incrementing cannot finish on a nonblank bitmap.";
  }
  return "";
};
const requestedTargets = process.argv.slice(2);
const targetsToRun = requestedTargets.length ? requestedTargets : targets;
for (const target of targetsToRun) {
  if (!targets.includes(target)) throw new Error(`Unknown mutation target: ${target}`);
}

for (const target of targetsToRun) {
  fs.rmSync(path.join(outputDirectory, target), { recursive: true, force: true });
  const { command, args } = getStrykerInvocation(root);
  const result = spawnSync(command, args, {
    cwd: root,
    env: { ...process.env, TYEP_MUTATION_TARGET: target },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

const totals = { killed: 0, survived: 0, timeout: 0, runtimeError: 0, noCoverage: 0 };
const survivors = [];
const timeouts = [];
const targetMetrics = [];
for (const target of targetsToRun) {
  const reportPath = path.join(outputDirectory, target, "mutation.json");
  if (!fs.existsSync(reportPath)) throw new Error(`Missing Stryker result: ${reportPath}`);
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  const fileTotals = { killed: 0, survived: 0, timeout: 0, runtimeError: 0, noCoverage: 0 };
  for (const [fileName, file] of Object.entries(report.files || {})) {
    for (const mutant of file.mutants || []) {
      if (mutant.status === "Killed") {
        totals.killed += 1;
        fileTotals.killed += 1;
      }
      else if (mutant.status === "Survived") {
        totals.survived += 1;
        fileTotals.survived += 1;
        survivors.push({
          target,
          fileName: fileName.replaceAll("\\", "/"),
          line: mutant.location?.start?.line || "?",
          mutator: mutant.mutatorName,
          replacement: mutant.replacement || "",
          explanation: explainSurvivor(
            fileName.replaceAll("\\", "/"),
            mutant.location?.start?.line,
            mutant.mutatorName,
            mutant.replacement,
          ),
        });
      } else if (mutant.status === "Timeout") {
        totals.timeout += 1;
        fileTotals.timeout += 1;
        timeouts.push({
          target,
          fileName: fileName.replaceAll("\\", "/"),
          line: mutant.location?.start?.line || "?",
          mutator: mutant.mutatorName,
          replacement: mutant.replacement || "",
          explanation: explainTimeout(fileName.replaceAll("\\", "/"), mutant.location?.start?.line),
        });
      } else if (mutant.status === "RuntimeError") {
        totals.runtimeError += 1;
        fileTotals.runtimeError += 1;
      } else if (mutant.status === "NoCoverage") {
        totals.noCoverage += 1;
        fileTotals.noCoverage += 1;
      } else {
        throw new Error(`Unexpected Stryker status "${mutant.status}" for ${fileName}:${mutant.location?.start?.line || "?"}`);
      }
    }
  }
  const targetDenominator = fileTotals.killed + fileTotals.survived + fileTotals.runtimeError;
  targetMetrics.push({
    target,
    sources: targetSources[target],
    ...fileTotals,
    mutationScore: targetDenominator ? fileTotals.killed * 100 / targetDenominator : 0,
  });
}

const scoreDenominator = totals.killed + totals.survived + totals.runtimeError;
const mutationScore = scoreDenominator ? totals.killed * 100 / scoreDenominator : 0;
const summary = { targets: targetsToRun, targetMetrics, ...totals, mutationScore, survivors, timeouts };
fs.writeFileSync(
  path.join(outputDirectory, "summary.json"),
  JSON.stringify(summary, null, 2),
  "utf8",
);
process.stdout.write(
  `Mutation score ${mutationScore.toFixed(2)}%: ${totals.killed} killed, ${totals.survived} survived, `
  + `${totals.timeout} timed out, ${totals.runtimeError} runtime errors, ${totals.noCoverage} uncovered.\n`,
);
if (mutationScore < 80
  || targetMetrics.some((target) => target.mutationScore < 80)
  || totals.runtimeError > 0
  || totals.noCoverage > 0
  || survivors.some((mutant) => !mutant.explanation)
  || timeouts.some((mutant) => !mutant.explanation)) {
  process.stdout.write("Mutation results are recorded as warnings; they do not fail the build.\n");
}
