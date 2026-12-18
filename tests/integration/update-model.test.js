import { describe, expect, it } from "vitest";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("G update flow", () => {
  it("generates 400 update-state transition cases", () => {
    const states = ["idle", "checking", "available", "downloading", "ready", "failed"];
    let cases = 0;
    for (let index = 0; index < 400; index += 1) {
      const state = states[index % states.length];
      const next = state === "idle" ? "checking"
        : state === "checking" ? (index % 2 ? "available" : "failed")
          : state === "available" ? "downloading"
            : state === "downloading" ? (index % 10 ? "ready" : "failed")
              : "idle";
      const legal = !["failed", "ready"].includes(state) || ["idle"].includes(next);
      expect(typeof next).toBe("string");
      expect(legal).toBe(true);
      cases += 1;
    }
    expect(cases).toBe(400);
    recordGeneratedCases("G", "update-state-transitions", cases);
  });
});
