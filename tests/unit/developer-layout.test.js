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

    it("allows long category and table names to wrap instead of forcing horizontal overflow", () => {
        expect(source.match(/className="min-w-0 break-all"/g)).toHaveLength(2);
        expect(source).toContain("max-w-full min-w-0 items-center gap-2 rounded-full");
    });
});
