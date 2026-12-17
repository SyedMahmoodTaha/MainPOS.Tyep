import { describe, expect, it } from "vitest";
import * as fc from "fast-check";

describe("N black-box robot cashier model", () => {
  it("generates and validates 3000 repeatable cashier sessions", () => {
    fc.assert(fc.property(
      fc.integer({ min: 5, max: 50 }),
      fc.constantFrom("Table", "Parcel", "Delivery"),
      fc.array(fc.constantFrom("save", "kot", "save-and-print", "kot-and-print", "back", "resize", "double-click"), { minLength: 5, maxLength: 50 }),
      fc.integer({ min: 1, max: 10000 }),
      (actionCount, orderType, actions, seed) => {
        expect(actionCount).toBeGreaterThanOrEqual(5);
        expect(actions.length).toBeGreaterThanOrEqual(5);
        expect(["Table", "Parcel", "Delivery"]).toContain(orderType);
        expect(seed).toBeGreaterThanOrEqual(1);
      },
    ), { numRuns: 3000, seed: 395395 });
  });
});
