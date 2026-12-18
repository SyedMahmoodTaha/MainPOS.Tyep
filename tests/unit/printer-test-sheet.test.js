import { describe, expect, it } from "vitest";
import { createPrinterTestSheet } from "../../src/utils/printerTestSheet.js";

describe("printer test sheet", () => {
    it("includes the visual checks needed to diagnose thermal output", () => {
        const html = createPrinterTestSheet(80);

        expect(html).toContain("width: 72mm");
        expect(html).toContain("background: #000");
        expect(html).toContain("linear-gradient(to right, #fff, #000)");
        expect(html).toContain('alt="Lassi Shop logo"');
        expect(html).toContain("Small text:");
        expect(html).toContain("Medium text:");
        expect(html).toContain("Large text:");
        expect(html).toContain("mm</span>");
        expect(html).toContain("border: 1px solid #000");
    });

    it("uses the 48 mm printable area on a 58 mm roll", () => {
        const html = createPrinterTestSheet(58);

        expect(html).toContain("width: 58mm");
        expect(html).toContain("width: 48mm");
        expect(html).toContain("48 mm</span>");
    });
});
