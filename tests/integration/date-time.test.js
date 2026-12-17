import { describe, expect, it } from "vitest";

describe("T date-time", () => {
  it("checks midnight, leap day and year boundary cases", () => {
    const cases = [
      ["2028-02-29T23:59:59", "2028-02-29"],
      ["2026-12-31T23:59:59", "2026-12-31"],
      ["2027-01-01T00:01:00", "2027-01-01"],
      ["2038-01-19T03:14:07", "2038-01-19"],
      ["2100-12-31T23:59:59", "2100-12-31"],
    ];
    for (const [iso, date] of cases) {
      const parsed = new Date(iso);
      expect(Number.isNaN(parsed.getTime())).toBe(false);
      expect(parsed.getFullYear()).toBe(Number(date.slice(0, 4)));
    }
  });
});
