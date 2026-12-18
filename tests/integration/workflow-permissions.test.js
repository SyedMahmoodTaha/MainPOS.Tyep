import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readPermissions = (file) => {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    const block = source.match(/^permissions:\s*\n((?:[ \t]+[\w-]+:\s*[\w-]+\s*\n?)+)/m)?.[1];
    if (!block) throw new Error(`Could not read workflow permissions from ${file}.`);
    return Object.fromEntries(
        [...block.matchAll(/^\s+([\w-]+):\s*([\w-]+)\s*$/gm)]
            .map(([, permission, level]) => [permission, level]),
    );
};

describe("reusable Windows workflow permissions", () => {
    it("grants the caller every permission required by the verification workflow", () => {
        const caller = readPermissions("../../.github/workflows/windows-test-build.yml");
        const reusable = readPermissions("../../.github/workflows/windows-verification.yml");

        for (const [permission, level] of Object.entries(reusable)) {
            expect(caller[permission], `caller must grant ${permission}: ${level}`).toBe(level);
        }
    });
});
