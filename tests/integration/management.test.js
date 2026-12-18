import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Y test management and documentation", () => {
  it("verifies the test plan, owner guide and hardware checklist exist", () => {
    const root = path.resolve(process.cwd());
    for (const file of ["TEST-PLAN.md", "OWNER-GUIDE.md", "HARDWARE-CHECKLIST.md", "TEST-REPORT.md", "OWNER-SIGNOFF.json"]) {
      expect(fs.existsSync(path.join(root, file))).toBe(true);
    }
  });
});
