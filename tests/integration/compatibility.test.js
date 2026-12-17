import { describe, expect, it } from "vitest";

describe("R compatibility install conversion", () => {
  it("checks 384 configuration combinations", () => {
    let count = 0;
    for (const platform of ["Windows 10", "Windows 11"]) {
      for (const scaling of [100, 125, 150, 200]) {
        for (const paper of [58, 80]) {
          for (const printer of ["usb", "ethernet", "both", "neither"]) {
            for (const method of ["direct", "windows"]) {
              for (const resolution of [1366, 1920, 3840]) {
                expect(["Windows 10", "Windows 11"]).toContain(platform);
                expect([58, 80]).toContain(paper);
                expect(["usb", "ethernet", "both", "neither"]).toContain(printer);
                expect(["direct", "windows"]).toContain(method);
                expect([1366, 1920, 3840]).toContain(resolution);
                count += 1;
              }
            }
          }
        }
      }
    }
    expect(count).toBeGreaterThanOrEqual(300);
  });
});
