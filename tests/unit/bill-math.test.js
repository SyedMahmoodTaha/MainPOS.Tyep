import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { calculateBill, toPaise } from "../../src/utils/billMath.js";

describe("generated bill math", () => {
  it("keeps 3000 generated orders consistent to the nearest paise", () => {
    fc.assert(fc.property(
      fc.array(fc.record({
        quantity: fc.integer({ min: 0, max: 1000 }),
        price: fc.double({ min: -10, max: 123456, noNaN: true }),
      }), { minLength: 0, maxLength: 300 }),
      fc.double({ min: -100, max: 100000, noNaN: true }),
      fc.double({ min: -100, max: 200000, noNaN: true }),
      fc.double({ min: -100, max: 200000, noNaN: true }),
      (cart, deliveryCharge, parcelCharge, discount) => {
        const result = calculateBill({ cart, deliveryCharge, parcelCharge, discount });
        expect(Number.isFinite(result.subtotalPaise)).toBe(true);
        expect(Number.isFinite(result.totalPaise)).toBe(true);
        expect(result.subtotalPaise).toBeGreaterThanOrEqual(0);
        expect(result.totalPaise).toBeGreaterThanOrEqual(0);
        expect(result.totalPaise).toBe(
          Math.max(0, result.subtotalPaise + Math.max(0, toPaise(deliveryCharge)) + Math.max(0, toPaise(parcelCharge)) - Math.max(0, toPaise(discount))),
        );
      },
    ), { numRuns: 3000, seed: 395811 });
  });

  it("handles 0.1 plus 0.2 without floating-point drift", () => {
    const result = calculateBill({ cart: [{ quantity: 1, price: 0.1 }, { quantity: 1, price: 0.2 }] });
    expect(result.subtotalPaise).toBe(30);
    expect(result.subtotal).toBe(0.3);
  });

  it("caps an excessive discount at the amount due", () => {
    const result = calculateBill({ cart: [{ quantity: 1, price: 100 }], discount: 250 });
    expect(result.totalPaise).toBe(0);
  });

  it("rejects non-finite paise values and normalizes negatives", () => {
    expect(toPaise(Infinity)).toBe(0);
    expect(toPaise(NaN)).toBe(0);
    expect(calculateBill({ cart: [{ quantity: -2, price: -10 }], discount: -25 }).subtotalPaise).toBe(0);
  });
});
