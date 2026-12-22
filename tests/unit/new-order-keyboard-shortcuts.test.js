import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/NewOrder.jsx", import.meta.url), "utf8");

describe("New Order keyboard shortcuts", () => {
    it("focuses item code, menu search and KOT search from I, S and K", () => {
        expect(source).toContain("const fields = { i: itemCodeRef, s: menuSearchRef, k: kotSearchRef };");
        expect(source).toContain("ref={itemCodeRef}");
        expect(source).toContain("ref={menuSearchRef}");
        expect(source).toContain("ref={kotSearchRef}");
        expect(source).toContain('window.addEventListener("keydown", focusOrderField)');
    });

    it("does not steal shortcuts while the user is typing or in a dialog", () => {
        expect(source).toContain('target.closest("input, textarea, select, [role=\'dialog\']")');
        expect(source).toContain("event.altKey || event.ctrlKey || event.metaKey || event.shiftKey");
    });
});
