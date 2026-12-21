import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../src/index.css", import.meta.url), "utf8");
const ordersSource = readFileSync(new URL("../../src/pages/Orders.jsx", import.meta.url), "utf8");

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
        expect(ordersSource).toContain('"bg-[#fbf52b] text-black" : "bg-accent text-ink"');
        expect(ordersSource).toContain('"bg-black/10 text-black"');
        expect(contrastRatio("#000000", "#fbf52b")).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio("#000000", compositeBlack("#fbf52b", 0.1))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio("#000000", compositeBlack("#fbf52b", 0.2))).toBeGreaterThanOrEqual(4.5);
        expect(ordersSource).not.toContain("disabled:opacity-50");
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
