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
});
