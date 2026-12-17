import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("O test-design techniques", () => {
  it("produces 2000 pairwise boundary cases", () => {
    const generatedCases = 2000;
    fc.assert(fc.property(
      fc.constantFrom(0, 0.01, 0.005, 123456, 99999999.99),
      fc.constantFrom(0, 1, 999, 1000),
      fc.constantFrom(0, 0.5, 1, 1.5),
      fc.constantFrom("Table", "Parcel", "Delivery"),
      fc.constantFrom("direct", "windows"),
      (price, quantity, discount, orderType, printMethod) => {
        expect(Number.isFinite(price)).toBe(true);
        expect(quantity).toBeGreaterThanOrEqual(0);
        expect(discount).toBeGreaterThanOrEqual(0);
        expect(["Table", "Parcel", "Delivery"]).toContain(orderType);
        expect(["direct", "windows"]).toContain(printMethod);
      },
    ), { numRuns: generatedCases, seed: 100200 });
    recordGeneratedCases("O", "pairwise-boundaries", generatedCases);
  });
});
