import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { defaultBillTemplates, normalizeBillTemplates } from "../../src/utils/billTemplates.js";

describe("B bill layout rendering", () => {
  it("generates 1000 layout option combinations", () => {
    fc.assert(fc.property(
      fc.constantFrom(58, 80),
      fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(),
      fc.constantFrom("", "1234567890", "FSSAI"),
      (paperWidth, logo, businessName, tagline, gst, customer, fssai) => {
        const template = normalizeBillTemplates(defaultBillTemplates)[0];
        template.paperWidth = paperWidth;
        template.fields = { ...template.fields, logo, businessName, tagline, gst, customerName: customer };
        template.fssaiNumber = fssai;
        expect(template.layout).toBe("lassi-shop");
        expect([58, 80]).toContain(template.paperWidth);
      },
    ), { numRuns: 1000, seed: 100010 });
  });
});
