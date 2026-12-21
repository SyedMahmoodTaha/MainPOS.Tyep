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
    it("uses warning foreground text on the yellow KOT card", () => {
        expect(ordersSource).toContain('"bg-warning-soft text-warning-foreground" : "bg-accent text-ink"');
        expect(ordersSource).not.toContain("disabled:opacity-50");
    });

    it.each([
        [":root,\\s*:root\\[data-theme=\"dark\"\\]", "dark"],
        [":root\\[data-theme=\"light\"\\]", "light"],
    ])("keeps every order-card text and badge state at 4.5:1 or better in the %s theme", (selector, theme) => {
        const colors = themeVariables(selector);
        const warningBadgeBackground = compositeBlack(colors["warning-soft"], 0.1);
        const warningHoverBackground = compositeBlack(colors["warning-soft"], 0.2);
        const savedBadgeBackground = compositeBlack(colors.accent, 0.1);
        const savedHoverBackground = compositeBlack(colors.accent, 0.2);

        expect(contrastRatio(colors["warning-foreground"], colors["warning-soft"]), `${theme} KOT card`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["warning-foreground"], warningBadgeBackground), `${theme} KOT badge`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["warning-foreground"], warningHoverBackground), `${theme} KOT hover button`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["text-inverse"], colors.accent), `${theme} saved card`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["text-inverse"], savedBadgeBackground), `${theme} saved badge`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["text-inverse"], savedHoverBackground), `${theme} saved hover button`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["success-foreground"], colors["success-soft"]), `${theme} paid badge`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors["solid-foreground"], colors.danger), `${theme} due badge`).toBeGreaterThanOrEqual(4.5);
    });
});
