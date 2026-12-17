import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { getButtonFlowAction } from "../../src/utils/buttonFlow.js";

describe("D button flow", () => {
  it("generated matrix covers 2000 button/order/edit/print combinations", () => {
    fc.assert(fc.property(
      fc.constantFrom("save", "kot", "save-and-print", "kot-and-print"),
      fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(),
      (button, orderExists, cartChanged, printSucceeded, printCashierToKitchen) => {
        const action = getButtonFlowAction({ button, orderExists, cartChanged, printSucceeded, printCashierToKitchen });
        if (button === "save" || button === "kot") {
          expect(action.print).toBeNull();
        }
        if (button === "save-and-print") {
          expect(action.printOnly).toBe("full");
          expect(action.savedDespitePrintFailure).toBe(!printSucceeded);
        }
        if (button === "kot-and-print" && printSucceeded) {
          expect(action.markKotSent).toBe(true);
        }
      },
    ), { numRuns: 2000, seed: 242424 });
  });
});
