import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { calculateBill, toPaise } from "../../src/utils/billMath.js";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("U baseline regression benchmark", () => {
  it("compares 2000 generated baseline order totals", () => {
    const generatedOrders = 2000;
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 300 }),
      fc.double({ min: 0, max: 123456, noNaN: true }),
      fc.integer({ min: 0, max: 1000 }),
      (count, price, quantity) => {
        const cart = Array.from({ length: count }, () => ({ price, quantity }));
        const result = calculateBill({ cart });
        const baselinePaise = cart.reduce((sum, item) => sum + toPaise(item.price) * item.quantity, 0);
        expect(result.subtotalPaise).toBe(baselinePaise);
      },
    ), { numRuns: generatedOrders, seed: 200020 });
    recordGeneratedCases("U", "baseline-orders", generatedOrders);
  });
});
