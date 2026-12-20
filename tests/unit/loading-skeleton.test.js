import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LoadingSkeleton from "../../src/components/shared/LoadingSkeleton";

describe("LoadingSkeleton", () => {
    it("announces loading accessibly and renders calm, static placeholder rows", () => {
        const markup = renderToStaticMarkup(createElement(LoadingSkeleton, {
            label: "Loading customers",
            rows: 2,
        }));

        expect(markup).toContain('role="status"');
        expect(markup).toContain('aria-busy="true"');
        expect(markup).toContain('aria-label="Loading customers"');
        expect(markup.match(/aria-hidden="true"/g)).toHaveLength(2);
        expect(markup).not.toContain("animate-pulse");
    });
});
