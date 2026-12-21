import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../electron/main.cjs", import.meta.url), "utf8");

describe("Electron window keyboard controls", () => {
    it("toggles fullscreen with F11 on Windows without repeated keydown toggles", () => {
        expect(source).toContain('window.webContents.on("before-input-event", (event, input) => {');
        expect(source).toContain('process.platform !== "win32" || input.type !== "keyDown" || input.key !== "F11" || input.isAutoRepeat');
        expect(source).toContain("event.preventDefault();\n        window.setFullScreen(!window.isFullScreen());");
    });
});
