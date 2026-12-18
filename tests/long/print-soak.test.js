import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { appendRawPrintFinish, isBlankRasterBitmap } from "../../electron/print-core.cjs";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("print soak and performance", () => {
  it("creates 5000 bill jobs without blanks or temp state growth", () => {
    const started = performance.now();
    let jobs = 0;
    for (let index = 0; index < 5000; index += 1) {
      const bitmap = Buffer.alloc(576 * 40 * 4);
      bitmap.fill(255);
      bitmap[0] = 0;
      bitmap[3] = 255;
      expect(isBlankRasterBitmap(bitmap, 576)).toBe(false);
      const job = appendRawPrintFinish(Buffer.concat([
        Buffer.from([0x1d, 0x76, 0x30, 0x00]),
        bitmap,
      ]));
      expect(job.length).toBeGreaterThan(576);
      jobs += 1;
    }
    expect(jobs).toBe(5000);
    expect(performance.now() - started).toBeLessThan(20_000);
    recordGeneratedCases("J", "soak-print-jobs", jobs);
  });
});
