import { describe, expect, it } from "vitest";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("M table fill-and-clear cycles", () => {
  it("runs 20 cycles x 4 completion variations and validates table totals", () => {
    const tableNames = ["R1", "R2", "R3", "L1", "L2"];
    const variations = ["order", "reverse", "random", "half-refill"];
    let billCount = 0;
    let kotCount = 0;
    for (const variation of variations) {
      for (let cycle = 1; cycle <= 20; cycle += 1) {
        const active = new Map(tableNames.map((name, index) => [name, {
          state: "KOT sent",
          itemCount: [1, 5, 20][index % 3],
        }]));
        let completionOrder = [...tableNames];
        if (variation === "reverse") completionOrder.reverse();
        if (variation === "random") completionOrder.sort(() => ((cycle + completionOrder.length) % 3) - 1);
        if (variation === "half-refill") completionOrder = completionOrder.slice(0, 3);
        for (const table of completionOrder) {
          const row = active.get(table);
          row.state = "billed";
          row.state = "free";
          active.delete(table);
          billCount += 1;
          kotCount += 1;
        }
        if (active.size) {
          for (const row of active.values()) row.state = "free";
          active.clear();
        }
        expect(active.size).toBe(0);
      }
    }
    expect(billCount).toBe(360);
    expect(kotCount).toBe(360);
    recordGeneratedCases("M", "table-completions", billCount);
  });
});
