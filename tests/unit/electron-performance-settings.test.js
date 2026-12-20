import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readPerformanceSettings, writePerformanceSettings } from "../../electron/performance-settings.cjs";

const temporaryDirectories = [];
const makeDirectory = () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tyep-performance-settings-"));
    temporaryDirectories.push(directory);
    return directory;
};

afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

describe("Electron performance settings", () => {
    it("uses hardware acceleration by default when no preference has been saved", () => {
        expect(readPerformanceSettings(makeDirectory())).toEqual({ disableHardwareAcceleration: false });
    });

    it("saves a restart-only preference and reads it back", () => {
        const directory = makeDirectory();
        const preference = { disableHardwareAcceleration: true };

        expect(writePerformanceSettings(directory, preference)).toEqual(preference);
        expect(readPerformanceSettings(directory)).toEqual(preference);
    });

    it("rejects malformed saved preferences instead of silently changing them", () => {
        const directory = makeDirectory();
        fs.writeFileSync(path.join(directory, "performance-settings.json"), "{\"disableHardwareAcceleration\":\"yes\"}");

        expect(() => readPerformanceSettings(directory)).toThrow(/invalid/i);
    });
});
