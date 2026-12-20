import path from "node:path";
import { describe, expect, it } from "vitest";
import { getStrykerInvocation } from "../../scripts/stryker-invocation.cjs";

describe("Stryker mutation runner", () => {
    it("uses the current Node executable and local JavaScript CLI on every platform", () => {
        const root = path.resolve("test project");
        const invocation = getStrykerInvocation(root);

        expect(invocation.command).toBe(process.execPath);
        expect(invocation.args).toEqual([
            path.join(root, "node_modules", "@stryker-mutator", "core", "bin", "stryker.js"),
            "run",
            "stryker.config.mjs",
        ]);
    });
});
