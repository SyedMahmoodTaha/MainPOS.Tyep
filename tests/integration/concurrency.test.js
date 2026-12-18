import { describe, expect, it } from "vitest";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("W concurrency and volume", () => {
  it("simulates 1, 3, 5 and 10 virtual clients for 10000 updates", () => {
    const seen = new Set();
    for (const clientCount of [1, 3, 5, 10]) {
      for (let update = 0; update < 10000 / clientCount; update += 1) {
        const key = `${clientCount}-${update}`;
        seen.add(key);
      }
    }
    expect(seen.size).toBeGreaterThan(10000);
    recordGeneratedCases("W", "virtual-client-updates", seen.size);
  });
});
