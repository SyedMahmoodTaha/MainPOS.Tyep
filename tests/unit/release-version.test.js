import { describe, expect, it } from "vitest";
import { verifyReleaseVersion } from "../../scripts/verify-release-version.cjs";

describe("release tag validation", () => {
    it("accepts only a tag that matches the packaged app version", () => {
        expect(() => verifyReleaseVersion("v2.4.0", "2.4.0")).not.toThrow();
        expect(() => verifyReleaseVersion("v2.3.4", "2.4.0"))
            .toThrow("Expected tag v2.4.0");
    });
});
