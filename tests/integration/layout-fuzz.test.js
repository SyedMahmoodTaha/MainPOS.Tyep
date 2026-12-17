import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { normalizeBillTemplates } from "../../src/utils/billTemplates.js";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("printer layout migration fuzz", () => {
  it("normalizes 1000 generated settings files to exactly two layouts", () => {
    const generatedSettings = 1000;
    fc.assert(fc.property(
      fc.array(fc.record({
        id: fc.oneof(fc.constant("classic"), fc.constant("kitchen-compact"), fc.constant("minimal"), fc.constant("customer"), fc.string()),
        layout: fc.oneof(fc.constant("lassi-shop"), fc.constant("kot"), fc.constant("minimal"), fc.constant("customer"), fc.constant("custom"), fc.string()),
        name: fc.string({ maxLength: 500 }),
        leftPaddingMm: fc.oneof(fc.integer({ min: -100, max: 100 }), fc.constant("bad")),
        rightPaddingMm: fc.oneof(fc.integer({ min: -100, max: 100 }), fc.constant("bad")),
        horizontalPaddingMm: fc.oneof(fc.integer({ min: -100, max: 100 }), fc.constant("bad")),
      }), { minLength: 0, maxLength: 30 }),
      (settings) => {
        const normalized = normalizeBillTemplates(settings);
        expect(normalized).toHaveLength(2);
        expect(normalized.map((template) => template.layout).sort()).toEqual(["kot", "lassi-shop"]);
        expect(normalized.every((template) => Number.isFinite(template.leftPaddingMm) || template.layout === "kot")).toBe(true);
      },
    ), { numRuns: generatedSettings, seed: 204416 });
    recordGeneratedCases("E", "legacy-settings", generatedSettings);
  });
});
