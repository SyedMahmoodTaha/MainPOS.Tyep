import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/NewOrder.jsx", import.meta.url), "utf8");

describe("New Order detail headings", () => {
    it("keeps the collapsed detail title vertically centered without changing its left alignment", () => {
        const collapsedClasses = source.match(/\$\{detailsOpen \? "max-h-96 translate-y-0 opacity-100" : "([^"]+)"\}/)?.[1];

        expect(collapsedClasses).toContain("max-h-20");
        expect(source).toContain('className="flex items-center justify-between"');
        expect(source).not.toContain("grid-cols-[44px_minmax(0,1fr)_44px]");
        expect(source).not.toContain('text-center text-lg font-semibold">Table details');
    });
});
