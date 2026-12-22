import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../src/index.css", import.meta.url), "utf8");
const ordersSource = readFileSync(new URL("../../src/pages/Orders.jsx", import.meta.url), "utf8");
const tablesSource = readFileSync(new URL("../../src/pages/Tables.jsx", import.meta.url), "utf8");

const themeVariables = (selector) => {
    const block = css.match(new RegExp(`${selector}\\s*\\{([^}]+)\\}`))?.[1] || "";
    return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-fA-F]{6});/g)].map((match) => [match[1], match[2]]));
};

const luminance = (hex) => {
    const channels = hex.slice(1).match(/.{2}/g).map((channel) => Number.parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) => (
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const contrastRatio = (foreground, background) => {
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
};

const compositeBlack = (background, opacity) => `#${background.slice(1).match(/.{2}/g).map((channel) => (
    Math.round(Number.parseInt(channel, 16) * (1 - opacity)).toString(16).padStart(2, "0")
)).join("")}`;

describe("saved order card contrast", () => {
    it("uses only the requested yellow and black on KOT cards", () => {
        expect(ordersSource).toContain('"bg-[#fff59d] text-black hover:bg-[#fff176]" : "bg-accent text-ink hover:bg-accent-hover"');
        expect(ordersSource).toContain('"bg-black/10 text-black"');
        expect(contrastRatio("#000000", "#fff59d")).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio("#000000", compositeBlack("#fff59d", 0.1))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio("#000000", compositeBlack("#fff59d", 0.2))).toBeGreaterThanOrEqual(4.5);
        expect(ordersSource).not.toContain("disabled:opacity-50");
        expect(ordersSource).toContain("hover:-translate-y-0.5 hover:shadow-lg");
    });

    it("keeps occupied table cards light and their action buttons aligned", () => {
        expect(tablesSource).toContain('isOccupied ? "bg-[#fff59d] text-black hover:bg-[#fff176]"');
        expect(tablesSource).toContain('className="absolute inset-x-1.5 bottom-1.5 z-10 grid h-8 grid-cols-3 gap-1"');
        expect(tablesSource).toContain("<span>KOT</span>");
        expect(tablesSource).toContain('title="Settle bill"');
        expect(tablesSource).not.toContain("overflow-hidden rounded-[10px] border border-black/20");
        expect(tablesSource).not.toContain("translate-y-1/2");
    });

    it.each([
        [":root,\\s*:root\\[data-theme=\"dark\"\\]", "dark"],
        [":root\\[data-theme=\"light\"\\]", "light"],
    ])("preserves saved-card text and badge contrast in the %s theme", (selector, theme) => {
        const colors = themeVariables(selector);
        const savedBadgeBackground = compositeBlack(colors.accent, 0.1);
        const savedHoverBackground = compositeBlack(colors.accent, 0.2);

        expect(contrastRatio(colors["text-inverse"], colors.accent), `${theme} saved card`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["text-inverse"], savedBadgeBackground), `${theme} saved badge`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["text-inverse"], savedHoverBackground), `${theme} saved hover button`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["success-foreground"], colors["success-soft"]), `${theme} paid badge`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["solid-foreground"], colors.danger), `${theme} due badge`).toBeGreaterThanOrEqual(4.5);
    });
});
