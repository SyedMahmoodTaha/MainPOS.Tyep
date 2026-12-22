import { beforeEach, describe, expect, it, vi } from "vitest";

describe("Business profile validation", () => {
    beforeEach(() => {
        vi.resetModules();
        vi.stubGlobal("window", { dispatchEvent: vi.fn() });
        vi.stubGlobal("localStorage", {
            getItem: vi.fn(() => null),
            setItem: vi.fn(),
        });
    });

    it("accepts a properly formatted PAN, PIN, phone, email and FSSAI", async () => {
        const profile = await import("../../src/utils/businessProfile.js");
        expect(profile.validatePin("560001")).toBe(true);
        expect(profile.validatePhone("9611648843")).toBe(true);
        expect(profile.validateEmail("owner@example.com")).toBe(true);
        expect(profile.validatePan("ABCDE1234F")).toBe(true);
        expect(profile.validateFssai("12345678901234")).toBe(true);
    });

    it("rejects invalid PAN, PIN, phone, email and FSSAI values", async () => {
        const profile = await import("../../src/utils/businessProfile.js");
        expect(profile.validatePin("5600")).toBe(false);
        expect(profile.validatePhone("123")).toBe(false);
        expect(profile.validateEmail("owner@")).toBe(false);
        expect(profile.validatePan("ABC123")).toBe(false);
        expect(profile.validateFssai("123")).toBe(false);
    });

    it("rejects a GSTIN with an invalid check character", async () => {
        const profile = await import("../../src/utils/businessProfile.js");
        const gstin = "29ABCDE1234F1Z5";
        expect(profile.validateGstin(gstin)).not.toBe("");
    });
});
