import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const menuItemCardSource = readFileSync(new URL("../../src/components/orders/MenuItemCard.jsx", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../../src/index.css", import.meta.url), "utf8");

const themeTokenBlocks = [
    themeCss.match(/:root,\s*:root\[data-theme="dark"\]\s*\{([^}]+)\}/)?.[1],
    themeCss.match(/:root\[data-theme="light"\]\s*\{([^}]+)\}/)?.[1],
];

const readThemeTokens = (block) => {
    const readColor = (name) => {
        const value = block.match(new RegExp(`${name}:\\s*(#[\\da-f]{6})`, "i"))?.[1];
        if (!value) throw new Error(`Could not find ${name} in theme tokens`);
        return value;
    };
    return {
        background: readColor("--accent"),
        foreground: readColor("--text-inverse"),
    };
};

const contrastRatio = (first, second) => {
    const luminance = (color) => {
        const channels = color.match(/[0-9a-f]{2}/gi).map((channel) => parseInt(channel, 16) / 255);
        const [red, green, blue] = channels.map((channel) => (
            channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
        ));
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const firstLuminance = luminance(first);
    const secondLuminance = luminance(second);
    return (Math.max(firstLuminance, secondLuminance) + 0.05)
        / (Math.min(firstLuminance, secondLuminance) + 0.05);
};

describe("New Order selected-item badge", () => {
    it("keeps its count readable when the item card is hovered in both themes", () => {
        const badgeClassName = menuItemCardSource.match(
            /selectedQuantity > 0 && \(\s*<span\b[^>]*className="([^"]+)"[^>]*aria-label=/,
        )?.[1];
        expect(badgeClassName).toBeDefined();
        expect(badgeClassName).toContain("bg-accent");
        expect(badgeClassName).toContain("text-ink");
        expect(badgeClassName).not.toContain("group-hover:");

        for (const block of themeTokenBlocks) {
            expect(block).toBeDefined();
            const { background, foreground } = readThemeTokens(block);
            expect(contrastRatio(background, foreground)).toBeGreaterThanOrEqual(4.5);
        }
    });
});
