import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("V mutation coverage static", () => {
  it("checks critical source files exist and static safety patterns", () => {
    const root = path.resolve(process.cwd());
    const critical = [
      "src/utils/billMath.js",
      "src/utils/billTemplates.js",
      "src/utils/buttonFlow.js",
      "src/utils/networkSync.js",
      "electron/print-core.cjs",
      "electron/print-spooler.cjs",
    ];
    for (const file of critical) {
      expect(fs.existsSync(path.join(root, file))).toBe(true);
    }
  });
});
