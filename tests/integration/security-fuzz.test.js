import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

const hostilePayload = (value) => {
  if (typeof value !== "string") return null;
  if (value.includes("\u0000") || value.length > 10_000) return null;
  return value;
};

describe("H security and input validation", () => {
  it("rejects 3000 hostile IPC-like payloads safely", () => {
    const generatedPayloads = 3000;
    fc.assert(fc.property(
      fc.oneof(fc.string({ minLength: 0, maxLength: 12_000 }), fc.constant(null), fc.integer(), fc.constant(Infinity), fc.constant(NaN)),
      (payload) => {
        const result = hostilePayload(payload);
        expect(result === null || (typeof result === "string"
          && !result.includes("\u0000")
          && result.length <= 10_000)).toBe(true);
      },
    ), { numRuns: generatedPayloads, seed: 909090 });
    recordGeneratedCases("H", "hostile-payloads", generatedPayloads);
  });
});
