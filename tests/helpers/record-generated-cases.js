import fs from "node:fs";
import path from "node:path";

export const recordGeneratedCases = (area, workload, count) => {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new TypeError("Generated-case counts must be non-negative safe integers.");
  }
  const directory = path.join(process.cwd(), "test-results", "generated-cases");
  fs.mkdirSync(directory, { recursive: true });
  const fileName = `${area}-${workload}`.replace(/[^A-Za-z0-9._-]/g, "-");
  fs.writeFileSync(
    path.join(directory, `${fileName}.json`),
    JSON.stringify({ area, workload, count }),
    "utf8",
  );
};
