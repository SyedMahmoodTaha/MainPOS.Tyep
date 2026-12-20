import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/components/orders/MenuItemCard.jsx", import.meta.url), "utf8");

describe("New Order menu item keyboard focus", () => {
    it("keeps a visible focus ring inside the card instead of outlining its outside edge", () => {
        const className = source.match(/<button[\s\S]*?className="([^"]+)"/)?.[1];

        expect(className).toContain("focus-visible:ring-2");
        expect(className).toContain("focus-visible:ring-inset");
    });
});
