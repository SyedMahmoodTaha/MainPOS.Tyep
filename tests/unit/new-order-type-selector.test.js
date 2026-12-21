import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/NewOrder.jsx", import.meta.url), "utf8");

describe("New Order type selector", () => {
    it("uses one accessible, directly selectable segmented control for all order types", () => {
        const selector = source.match(/<div role="group" aria-label="Order type"[\s\S]*?<\/div>/)?.[0];
        expect(selector).toBeDefined();
        for (const orderType of ["Table", "Parcel", "Takeaway", "Delivery"]) {
            expect(selector).toContain(`"${orderType}"`);
        }
        expect(selector).toContain("aria-pressed={orderType === type}");
        expect(selector).toContain("else changeOrderType(type)");
        expect(selector).not.toContain("<select");
        expect(source).not.toContain('aria-label="Parcel or takeaway"');
    });

    it("shares the compact control sizing between order types and cart actions", () => {
        expect(source).toContain('const ORDER_SCREEN_BUTTON_CLASS = "min-h-11 rounded-[12px] border px-2 text-center text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";');
        expect(source).toContain("className={`${ORDER_SCREEN_BUTTON_CLASS} ${orderType === type");
        expect(source).toContain("className={`${ORDER_SCREEN_BUTTON_CLASS} col-span-1");
    });
});
