import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { calculateBill, toPaise } from "../../src/utils/billMath.js";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("generated bill math", () => {
  it("keeps 3000 generated orders consistent to the nearest paise", () => {
    const generatedOrders = 3000;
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
    ), { numRuns: generatedOrders, seed: 395811 });
    recordGeneratedCases("A", "bill-orders", generatedOrders);
  });

  it("handles 0.1 plus 0.2 without floating-point drift", () => {
    const result = calculateBill({ cart: [{ quantity: 1, price: 0.1 }, { quantity: 1, price: 0.2 }] });
    expect(result.subtotalPaise).toBe(30);
    expect(result.subtotal).toBe(0.3);
  });

  it("preserves a whole-line message price when it cannot divide into whole paise per item", () => {
    const result = calculateBill({
      cart: [{ quantity: 3, price: 100 / 3, lineTotal: 100 }],
    });
    expect(result.subtotalPaise).toBe(10000);
    expect(result.subtotal).toBe(100);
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

  it("rounds positive and negative currency values consistently", () => {
    expect(toPaise(1.005)).toBe(101);
    expect(toPaise(-1.005)).toBe(-101);
    expect(toPaise(-0.1)).toBe(-10);
    expect(Object.is(toPaise(0), -0)).toBe(false);
  });

  it("normalizes non-array carts and missing item amounts without throwing", () => {
    expect(calculateBill().subtotalPaise).toBe(0);
    expect(calculateBill({ cart: null }).subtotalPaise).toBe(0);
    expect(calculateBill({ cart: "not-an-array" }).subtotalPaise).toBe(0);
    expect(calculateBill({ cart: [null, {}, { quantity: "2", price: "1.25" }] })).toMatchObject({
      subtotalPaise: 250,
      totalPaise: 250,
      subtotal: 2.5,
      total: 2.5,
    });
  });
});
