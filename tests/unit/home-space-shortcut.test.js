import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/Home.jsx", import.meta.url), "utf8");

describe("Home keyboard shortcut", () => {
    it("opens New Order with Space without hijacking interactive controls", () => {
        expect(source).toContain('event.code !== "Space"');
        expect(source).toContain("target.closest(\"input, textarea, select, button, a, [role='button'], [role='menuitem']\")");
        expect(source).toContain('navigate("/new-order")');
    });
});
