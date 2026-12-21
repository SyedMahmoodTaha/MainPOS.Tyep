import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const packageLock = JSON.parse(readFileSync(new URL("../../package-lock.json", import.meta.url), "utf8"));

describe("release package metadata", () => {
    it("keeps the app and npm lockfile versions aligned", () => {
        expect(packageLock.version).toBe(packageJson.version);
        expect(packageLock.packages[""].version).toBe(packageJson.version);
    });
});
