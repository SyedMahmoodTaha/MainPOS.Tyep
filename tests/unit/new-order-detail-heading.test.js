import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/NewOrder.jsx", import.meta.url), "utf8");

describe("New Order details dropdown", () => {
    it("keeps type-specific fields in an overlay within the cart", () => {
        expect(source).toContain('className="absolute left-4 right-4 top-[4.5rem] z-20 rounded-[12px] border border-border bg-surface-1 p-3 shadow-xl"');
        expect(source).toContain('aria-label={`${orderType} details`}');
        expect(source).not.toContain("order-details-panel");
    });

    it("closes after Enter commits the current details", () => {
        expect(source).toContain("const handleOrderDetailsKeyDown = (event) =>");
        expect(source).toContain('event.key !== "Enter"');
        expect(source).toContain("setDetailsOpen(false);");
        expect(source).toContain("onKeyDown={handleOrderDetailsKeyDown}");
    });

    it("checks occupied tables when the table number is edited", () => {
        expect(source).toContain(': field.name === "tableNumber"');
        expect(source).toContain("? handleTableNumberChange");
        expect(source).toContain("if (runningOrder) setTableCollision(runningOrder);");
        expect(source).toContain('aria-labelledby="table-collision-title"');
    });
});
