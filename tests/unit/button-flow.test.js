import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { getButtonFlowAction } from "../../src/utils/buttonFlow.js";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("D button flow", () => {
  it("generated matrix covers 2000 button/order/edit/print combinations", () => {
    const generatedFlows = 2000;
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
    ), { numRuns: generatedFlows, seed: 242424 });
    recordGeneratedCases("D", "button-flow-combinations", generatedFlows);
  });

  it.each([
    ["save", {}, { print: null, markKotSent: false }],
    ["kot", {}, { print: null, markKotSent: true }],
    ["save-and-print", { printSucceeded: true }, {
      print: "cashier",
      markKotSent: false,
      printOnly: "full",
      savedDespitePrintFailure: false,
    }],
    ["save-and-print", {}, {
      print: "cashier",
      markKotSent: false,
      printOnly: "full",
      savedDespitePrintFailure: true,
    }],
    ["kot-and-print", { printSucceeded: true }, {
      print: "kitchen",
      markKotSent: true,
      printOnly: "full",
      savedDespitePrintFailure: false,
    }],
    ["kot-and-print", { orderExists: true, cartChanged: true }, {
      print: "kitchen",
      markKotSent: false,
      printOnly: "changed",
      savedDespitePrintFailure: false,
    }],
    ["kot-and-print", { orderExists: true }, {
      print: "kitchen",
      markKotSent: false,
      printOnly: "none",
      savedDespitePrintFailure: false,
    }],
    ["kot-and-print", { printSucceeded: true, printCashierToKitchen: true }, {
      print: "cashier",
      markKotSent: true,
      printOnly: "full",
      savedDespitePrintFailure: false,
    }],
    ["unknown", {}, { print: null, markKotSent: false }],
  ])("returns the complete action for %s", (button, options, expected) => {
    expect(getButtonFlowAction({ button, ...options })).toEqual(expected);
  });

  it("uses safe defaults when the request is omitted", () => {
    expect(getButtonFlowAction()).toEqual({ print: null, markKotSent: false });
  });
});
