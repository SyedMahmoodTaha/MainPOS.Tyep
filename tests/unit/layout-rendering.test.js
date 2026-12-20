import { describe, expect, it, vi } from "vitest";
import * as fc from "fast-check";
import { defaultBillTemplates, normalizeBillTemplates } from "../../src/utils/billTemplates.js";
import { renderReceiptHtml } from "../../src/utils/orderStorage.js";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("B bill layout rendering", () => {
  it("renders the kitchen KOT test order with customer, items, note, and payment status", () => {
    vi.stubGlobal("window", { location: { href: "https://tyep.test/" } });
    try {
      const template = defaultBillTemplates.find((entry) => entry.id === "kitchen-compact");
      const html = renderReceiptHtml({
        orderNumber: "37",
        tokenNumber: "37",
        orderType: "Parcel",
        orderDetails: { customerName: "Taha", tableNumber: "R1" },
        cart: [
          { name: "Shawarma Roll", quantity: 2 },
          { name: "Veg Burger 2+1", quantity: 1 },
          { name: "French Fries (small)", quantity: 1 },
          { name: "Chicken Loaded", quantity: 1 },
        ],
        orderNote: "paid",
        paymentStatus: "due",
        createdAt: "2026-09-14T21:31:00",
      }, "kitchen", template);

      expect(html).toContain("KOT - 37");
      expect(html).toContain("Parcel/Take Away");
      expect(html).toContain("Taha");
      expect(html).toContain("R1");
      expect(html).toContain("Lassi Shop");
      expect(html).toContain("Shawarma Roll");
      expect(html).toContain("Customer Notes: paid");
      expect(html).toContain("Payment Status");
      expect(html).toContain("<strong>Due</strong>");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders 1000 generated receipt layouts", () => {
    const generatedRenders = 1000;
    vi.stubGlobal("window", { location: { href: "https://tyep.test/" } });
    try {
      fc.assert(fc.property(
        fc.constantFrom(58, 80),
        fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(),
        fc.constantFrom("", "1234567890", "FSSAI"),
        (paperWidth, logo, businessName, tagline, gst, customer, fssai) => {
          const template = normalizeBillTemplates(defaultBillTemplates)[0];
          template.paperWidth = paperWidth;
          template.fields = { ...template.fields, logo, businessName, tagline, gst, customerName: customer };
          template.fssaiNumber = fssai;
          const html = renderReceiptHtml({
            orderNumber: "R-1000",
            createdAt: "2026-01-02T03:04:05.000Z",
            orderType: "Parcel",
            cart: [{ name: "Mango Lassi", quantity: 2, price: 50 }],
            subtotal: 100,
            total: 100,
            charges: {},
          }, "cashier", template);
          expect(html).toContain(`@page { size: ${paperWidth === 58 ? 58 : 79}mm`);
          expect(html).toContain("R-1000");
          expect(html).toContain("Mango Lassi");
        },
      ), { numRuns: generatedRenders, seed: 100010 });
    } finally {
      vi.unstubAllGlobals();
    }
    recordGeneratedCases("B", "receipt-html-renders", generatedRenders);
  });
});
