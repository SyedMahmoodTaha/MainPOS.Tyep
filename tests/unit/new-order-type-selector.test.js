import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/NewOrder.jsx", import.meta.url), "utf8");
const cartSource = readFileSync(new URL("../../src/components/orders/CurrentOrderItems.jsx", import.meta.url), "utf8");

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
        expect(source).toContain('const ORDER_SCREEN_BUTTON_CLASS = "h-7 min-h-7 whitespace-nowrap rounded-[8px] border px-1.5 py-0 text-center text-[12px] leading-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";');
        expect(source).toContain("className={`${ORDER_SCREEN_BUTTON_CLASS} ${orderType === type");
        expect(source).toContain("className={`${ORDER_SCREEN_BUTTON_CLASS} col-span-2");
        expect(source).toContain("lg:grid-cols-[6fr_4fr]");
        expect(source).toContain('className="pos-panel flex min-h-0 flex-1 flex-col overflow-hidden p-5"');
        expect(source).toContain("flex size-7 min-w-7 items-center justify-center px-0");
        expect(cartSource).toContain('className="scrollbar-hide min-h-0 flex-1 overflow-y-auto py-4"');
    });
});
