import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { verifyReleaseVersion } from "../../scripts/verify-release-version.cjs";

describe("release tag validation", () => {
    it("accepts only a tag that matches the packaged app version", () => {
        const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

        expect(version).toBe("2.4.2");
        expect(() => verifyReleaseVersion(`v${version}`, version)).not.toThrow();
        expect(() => verifyReleaseVersion("v2.3.4", version))
            .toThrow(`Expected tag v${version}`);
    });
});
