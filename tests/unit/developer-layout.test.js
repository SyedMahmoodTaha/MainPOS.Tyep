import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/pages/Developer.jsx", import.meta.url), "utf8");

describe("Developer Mode responsive layout", () => {
    it("keeps the full page vertically scrollable and prevents content from widening its grid", () => {
        expect(source).toContain('className="h-screen overflow-x-hidden overflow-y-auto bg-surface-0');
        expect(source).toContain('className="mx-auto w-full max-w-6xl min-w-0"');
        expect(source).toContain('className="grid min-w-0 gap-4 lg:grid-cols-2"');
        expect(source).toContain('className="mt-4 w-full min-w-0 rounded-[20px]');
    });

    it("renders categories and tables as compact rows with accessible delete targets", () => {
        expect(source).toContain('grid max-h-64 grid-cols-1 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2');
        expect(source).toContain('className="flex min-w-0 items-center justify-between gap-2 rounded-[12px] border border-border bg-surface-0');
        expect(source.match(/className="flex size-11 shrink-0 items-center justify-center rounded-\[10px\]/g)).toHaveLength(2);
        expect(source).not.toContain("rounded-full bg-surface-2 px-3 py-2 text-sm");
    });
});
