import { createHash } from "node:crypto";
import {
    copyFileSync,
    mkdtempSync,
    mkdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { verifyReleaseVersion } from "../../scripts/verify-release-version.cjs";
import { buildUpdateManifest } from "../../scripts/write-update-manifest.cjs";

describe("release tag validation", () => {
    it("accepts only a tag that matches the packaged app version", () => {
        const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

        expect(version).toBe("2.4.8");
        expect(() => verifyReleaseVersion(`v${version}`, version)).not.toThrow();
        expect(() => verifyReleaseVersion("v2.3.4", version))
            .toThrow(`Expected tag v${version}`);
    });

    it("includes known user-visible issues when the report uses Windows line endings", () => {
        const tempRoot = mkdtempSync(path.join(tmpdir(), "tyep-release-notes-"));
        const scriptsDir = path.join(tempRoot, "scripts");
        mkdirSync(scriptsDir);
        copyFileSync(
            new URL("../../scripts/generate-release-notes.cjs", import.meta.url),
            path.join(scriptsDir, "generate-release-notes.cjs"),
        );
        writeFileSync(path.join(tempRoot, "package.json"), JSON.stringify({ version: "2.4.2" }));
        writeFileSync(
            path.join(tempRoot, "KNOWN-ISSUES.md"),
            [
                "# Known Issues",
                "",
                "**Failing test count:** 0",
                "",
                "## Failed tests and user-visible impact",
                "",
                "| None recorded | — | No failing test result was recorded. | — | No test-reported cashier problem. |",
                "",
                "## Known user-visible problems",
                "",
                "- Windows scaling can make printed bills oversized.",
                "- KOT printing does not match the preview.",
                "",
                "## Not done yet",
                "",
                "- Physical printer checks remain.",
                "",
            ].join("\r\n"),
            "utf8",
        );

        try {
            execFileSync(process.execPath, [path.join(scriptsDir, "generate-release-notes.cjs")], {
                cwd: tempRoot,
            });
            const notes = readFileSync(path.join(tempRoot, "release-notes.md"), "utf8");

            expect(notes).toContain("- Windows scaling can make printed bills oversized.");
            expect(notes).toContain("- KOT printing does not match the preview.");
            expect(notes).toContain("Press Enter in order details to keep the entered values and close the details panel.");
            expect(notes).toContain("Both PCs must be on 2.4.2.");
            expect(notes).toContain("Install the Setup from the previous release");
            expect(notes).toContain("Real printer output and owner pilot/UAT sign-off have not been verified by automation.");
            expect(notes).not.toContain("Failing test count:");
            expect(notes).not.toContain("No additional known printing problems were recorded.");
        } finally {
            rmSync(tempRoot, { recursive: true, force: true });
        }
    });

    it("writes update metadata matching the installer name, size and SHA-512 hash", () => {
        const content = Buffer.from("installer bytes");
        const metadata = buildUpdateManifest("2.4.7", "Tyep.Setup.2.4.7.exe", content, "2026-12-22T00:00:00.000Z");
        const expectedHash = createHash("sha512").update(content).digest("base64");

        expect(metadata).toContain("version: 2.4.7");
        expect(metadata).toContain("url: Tyep.Setup.2.4.7.exe");
        expect(metadata).toContain(`sha512: ${expectedHash}`);
        expect(metadata).toContain(`size: ${content.length}`);
        expect(metadata).toContain("path: Tyep.Setup.2.4.7.exe");
    });
});
