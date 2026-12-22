import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/NewOrder.jsx", import.meta.url), "utf8");
const cartSource = readFileSync(new URL("../../src/components/orders/CurrentOrderItems.jsx", import.meta.url), "utf8");

describe("New Order type selector", () => {
    it("uses three accessible icon buttons for the supported order types", () => {
        const selector = source.match(/<div role="group" aria-label="Order type"[\s\S]*?<\/div>/)?.[0];
        expect(selector).toBeDefined();
        for (const orderType of ["Table", "Parcel", "Delivery"]) {
            expect(selector).toContain(`"${orderType}"`);
        }
        expect(selector).not.toContain("Takeaway");
        expect(selector).toContain("MdOutlineTableBar");
        expect(selector).toContain("FaBagShopping");
        expect(selector).toContain("MdDeliveryDining");
        expect(selector).toContain("size-11 min-h-11 min-w-11 shrink-0 aspect-square");
        expect(selector).toContain("aria-pressed={orderType === type}");
        expect(selector).toContain("else changeOrderType(type)");
        expect(selector).not.toContain("<select");
        expect(source).not.toContain('aria-label="Parcel or takeaway"');
    });

    it("shares the compact control sizing between order types and cart actions", () => {
        expect(source).toContain('const ORDER_SCREEN_BUTTON_CLASS = "h-11 min-h-11 w-full whitespace-nowrap rounded-[8px] border px-2 text-center text-[13px] leading-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";');
        expect(source).toContain('role="group" aria-label="Order type"');
        expect(source).toContain("grid grid-cols-3 gap-2");
        expect(source).toContain("className={`${ORDER_SCREEN_BUTTON_CLASS} transition-colors");
        expect(source).toContain("lg:grid-cols-[6fr_4fr]");
        expect(source).toContain('<aside ref={orderListRef} className="pos-panel relative flex min-h-0 flex-1 flex-col overflow-y-auto p-5"');
        expect(source).toContain('className="flex-[1_0_auto]"');
        expect(source).toContain('className={`flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] border');
        expect(source).toContain('role="group" aria-label="Payment and order controls" className="flex shrink-0 gap-[5px] overflow-hidden rounded-[6px] border border-border bg-border"');
        expect(source).toContain('className={`flex size-11 min-h-11 min-w-11 items-center justify-center text-[10px]');
        expect(source).toContain('className="flex shrink-0 items-center border-b border-border pb-3"');
        expect(source).toContain('<div className="w-[20%] shrink-0" aria-hidden="true" />');
        expect(source).not.toContain('text-xl font-semibold">Current Order');
        expect(source).toContain('className="shrink-0 border-t border-border pt-2"');
        expect(cartSource).toContain('<div className="shrink-0 py-4">');
        expect(cartSource).not.toContain("overflow-y-auto");
    });

    it("opens type details as an overlay without shifting cart contents", () => {
        expect(source).toContain('className="absolute left-4 right-4 top-[4.5rem] z-20 rounded-[12px] border border-border bg-surface-1 p-3 shadow-xl"');
        expect(source).toContain("setDetailsOpen(Boolean(type))");
        expect(source).toContain("if (orderType === type) setDetailsOpen((isOpen) => !isOpen)");
        expect(source).toContain('const normalizeBillingOrderType = (type) => type === "Takeaway" ? "Parcel" : type;');
        expect(source).toContain("const orderTypeForBill = normalizeBillingOrderType(order.orderType)");
        expect(source).toContain("setOrderType(orderTypeForBill)");
        expect(source).not.toContain("order-details-panel");
    });
});
