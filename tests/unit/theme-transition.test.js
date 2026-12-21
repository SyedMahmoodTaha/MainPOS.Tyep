import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../src/index.css", import.meta.url), "utf8");

describe("theme transition", () => {
    it("uses a short transition on the root rather than animating the whole page", () => {
        const root = css.match(/:root\s*\{([^}]+)\}/)?.[1];
        expect(root).toBeDefined();
        expect(root).toContain("transition: color 100ms ease, background-color 100ms ease");
        expect(css).not.toContain("transition: background-color 180ms ease, color 180ms ease");
    });
});
