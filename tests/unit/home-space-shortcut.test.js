import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/Home.jsx", import.meta.url), "utf8");
const headerSource = readFileSync(new URL("../../src/components/shared/header.jsx", import.meta.url), "utf8");

describe("Home keyboard shortcut", () => {
    it("opens New Order with Space without hijacking interactive controls", () => {
        expect(source).toContain('event.code === "Space"');
        expect(source).toContain("target.closest(\"input, textarea, select, button, a, [role='button'], [role='menuitem']\")");
        expect(source).toContain('navigate("/new-order")');
    });

    it("opens Tables and Orders, and focuses global search with Ctrl+Space", () => {
        expect(source).toContain('key === "t"');
        expect(source).toContain('navigate("/Tables", { state: { from: "/" } })');
        expect(source).toContain('key === "o"');
        expect(source).toContain('navigate("/Orders", { state: { from: "/" } })');
        expect(source).toContain('event.code === "Space" && event.ctrlKey');
        expect(source).toContain('document.getElementById("global-search-input")?.focus()');
        expect(headerSource).toContain('id="global-search-input"');
    });
});
