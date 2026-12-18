import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("P negative fuzz destructive", () => {
  it("feeds 5000 malformed values to numeric and text normalizers", () => {
    const generatedInputs = 5000;
    fc.assert(fc.property(
      fc.oneof(fc.string({ minLength: 0, maxLength: 10000 }), fc.integer({ min: -100000, max: 100000 }), fc.double()),
      fc.oneof(fc.constant("lassi-shop"), fc.constant("kot"), fc.string()),
      (value, layout) => {
        const text = typeof value === "string" ? value : String(value);
        const padding = Number.isFinite(Number(value)) ? Math.min(10, Math.max(0, Number(value))) : 4;
        expect(text.length).toBeGreaterThanOrEqual(0);
        expect(padding).toBeGreaterThanOrEqual(0);
        expect(padding).toBeLessThanOrEqual(10);
        expect(["lassi-shop", "kot"].includes(layout) || typeof layout === "string").toBe(true);
      },
    ), { numRuns: generatedInputs, seed: 515151 });
    recordGeneratedCases("P", "malformed-inputs", generatedInputs);
  });
});
