import { afterEach, describe, expect, it } from "vitest";
import { notifyUser, requestConfirmation, resolveConfirmation, showUndoToast } from "../../src/utils/interactions";

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

afterEach(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
});

describe("in-app interaction requests", () => {
    it("resolves the matching confirmation request without using a browser dialog", async () => {
        const events = [];
        globalThis.window = { dispatchEvent: (event) => events.push(event) };
        globalThis.document = {
            activeElement: {
                getBoundingClientRect: () => ({ left: 10, top: 20, width: 40, height: 20 }),
            },
        };

        const decision = requestConfirmation({
            title: "Remove member?",
            message: "This account will be removed.",
            confirmLabel: "Remove",
        });

        expect(events[0].type).toBe("tyep-confirm-request");
        expect(events[0].detail).toMatchObject({
            title: "Remove member?",
            message: "This account will be removed.",
            confirmLabel: "Remove",
            triggerPoint: { x: 30, y: 30 },
        });
        resolveConfirmation(events[0].detail.id, true);
        await expect(decision).resolves.toBe(true);
    });

    it("publishes notices and five-second undo actions to the app host", () => {
        const events = [];
        const undo = () => {};
        globalThis.window = { dispatchEvent: (event) => events.push(event) };

        notifyUser("Printing failed");
        showUndoToast("Item removed", undo);

        expect(events.map((event) => event.type)).toEqual(["tyep-notice", "tyep-notice"]);
        expect(events[0].detail).toMatchObject({ message: "Printing failed", kind: "error" });
        expect(events[1].detail).toMatchObject({
            message: "Item removed",
            undoLabel: "Undo",
            duration: 5000,
            onUndo: undo,
        });
    });

    it("preserves completion and warning feedback kinds for toast styling", () => {
        const events = [];
        globalThis.window = { dispatchEvent: (event) => events.push(event) };

        notifyUser("Bill saved", { kind: "completion" });
        notifyUser("Printer offline. Check its connection.", { kind: "warning" });

        expect(events.map((event) => event.detail.kind)).toEqual(["completion", "warning"]);
    });
});
