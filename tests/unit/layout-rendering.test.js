import { describe, expect, it, vi } from "vitest";
import * as fc from "fast-check";
import { readFileSync } from "node:fs";
import { defaultBillTemplates, normalizeBillTemplates } from "../../src/utils/billTemplates.js";
import { renderReceiptHtml } from "../../src/utils/orderStorage.js";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

const electronMain = readFileSync(new URL("../../electron/main.cjs", import.meta.url), "utf8");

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
      expect(html).toContain("@page { size: 80mm auto");
      expect(html).toContain("width: 72mm");
      expect(html).toContain("font: 700 14px/1.35");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses the same receipt HTML for both raw KOT and customer-bill printing", () => {
    const printOrderSource = electronMain.slice(
      electronMain.indexOf("const printOrder = async"),
      electronMain.indexOf("app.whenReady().then"),
    );

    expect(printOrderSource.match(/renderReceiptHtmlToEscPos\(/g)).toHaveLength(2);
    expect(printOrderSource).not.toContain("createEscPosReceipt(order, destination");
    expect(printOrderSource).toContain("const printHtml = embedDefaultReceiptLogo(html, savedSettings.logoDarkness);");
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
