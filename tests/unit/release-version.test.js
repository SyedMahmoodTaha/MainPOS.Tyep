import { describe, expect, it } from "vitest";
import { verifyReleaseVersion } from "../../scripts/verify-release-version.cjs";

describe("release tag validation", () => {
    it("accepts only a tag that matches the packaged app version", () => {
        expect(() => verifyReleaseVersion("v2.3.5", "2.3.5")).not.toThrow();
        expect(() => verifyReleaseVersion("v2.3.4", "2.3.5"))
            .toThrow("Expected tag v2.3.5");
    });
});
