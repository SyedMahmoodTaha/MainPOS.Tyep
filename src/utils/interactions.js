let nextConfirmationId = 0;
const confirmationResolvers = new Map();

export const getInteractionOrigin = (element = document.activeElement) => {
    const rect = element?.getBoundingClientRect?.();
    return rect
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        : null;
};

export const requestConfirmation = ({ title = "Are you sure?", message, confirmLabel = "Continue", tone = "danger" }) => (
    new Promise((resolve) => {
        if (typeof window === "undefined") {
            resolve(false);
            return;
        }
        const triggerPoint = getInteractionOrigin();
        const id = ++nextConfirmationId;
        confirmationResolvers.set(id, resolve);
        window.dispatchEvent(new CustomEvent("tyep-confirm-request", {
            detail: {
                id,
                title,
                message,
                confirmLabel,
                tone,
                triggerElement: document.activeElement,
                triggerPoint,
            },
        }));
    })
);

export const resolveConfirmation = (id, confirmed) => {
    const resolve = confirmationResolvers.get(id);
    if (!resolve) return;
    confirmationResolvers.delete(id);
    resolve(confirmed);
};

export const notifyUser = (message, { kind = "error", duration = 3500 } = {}) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("tyep-notice", { detail: { message, kind, duration } }));
};

export const showUndoToast = (message, onUndo) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("tyep-notice", {
        detail: { message, kind: "status", duration: 5000, undoLabel: "Undo", onUndo },
    }));
};
