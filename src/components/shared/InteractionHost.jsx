import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { notifyUser, resolveConfirmation } from "../../utils/interactions";

const InteractionHost = () => {
    const [confirmation, setConfirmation] = useState(null);
    const [isClosing, setIsClosing] = useState(false);
    const [notice, setNotice] = useState(null);
    const panelRef = useRef(null);
    const cancelRef = useRef(null);

    const closeConfirmation = useCallback((confirmed) => {
        if (!confirmation || isClosing) return;
        resolveConfirmation(confirmation.id, confirmed);
        setIsClosing(true);
    }, [confirmation, isClosing]);

    useEffect(() => {
        const onConfirmation = (event) => {
            setConfirmation((current) => {
                if (current) resolveConfirmation(current.id, false);
                return event.detail;
            });
            setIsClosing(false);
        };
        const onNotice = (event) => setNotice(event.detail);
        window.addEventListener("tyep-confirm-request", onConfirmation);
        window.addEventListener("tyep-notice", onNotice);
        return () => {
            window.removeEventListener("tyep-confirm-request", onConfirmation);
            window.removeEventListener("tyep-notice", onNotice);
        };
    }, []);

    useLayoutEffect(() => {
        if (!confirmation || !panelRef.current) return;
        const panel = panelRef.current;
        const panelRect = panel.getBoundingClientRect();
        const point = confirmation.triggerPoint;
        const x = point ? Math.min(panelRect.width, Math.max(0, point.x - panelRect.left)) : panelRect.width / 2;
        const y = point ? Math.min(panelRect.height, Math.max(0, point.y - panelRect.top)) : panelRect.height / 2;
        panel.style.setProperty("--interaction-origin", `${x}px ${y}px`);
        cancelRef.current?.focus();
    }, [confirmation]);

    useEffect(() => {
        if (!confirmation || isClosing) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                closeConfirmation(false);
                return;
            }
            if (event.key !== "Tab" || !panelRef.current) return;
            const buttons = [...panelRef.current.querySelectorAll("button:not(:disabled)")];
            if (!buttons.length) return;
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [confirmation, isClosing, closeConfirmation]);

    useEffect(() => {
        if (!notice) return undefined;
        const timer = window.setTimeout(() => setNotice(null), notice.duration || 3500);
        return () => window.clearTimeout(timer);
    }, [notice]);

    const finishConfirmationAnimation = (event) => {
        if (event.target !== event.currentTarget || !isClosing) return;
        const trigger = confirmation?.triggerElement;
        setConfirmation(null);
        setIsClosing(false);
        trigger?.focus?.();
    };

    const undoNotice = async () => {
        const currentNotice = notice;
        setNotice(null);
        try {
            await currentNotice?.onUndo?.();
        } catch (error) {
            notifyUser(error instanceof Error ? error.message : String(error));
        }
    };

    return (
        <>
            {confirmation && (
                <div
                    className={`interaction-confirm-scrim ${isClosing ? "is-closing" : "is-open"}`}
                    onAnimationEnd={finishConfirmationAnimation}
                >
                    <section
                        ref={panelRef}
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="interaction-confirm-title"
                        aria-describedby="interaction-confirm-message"
                        className={`interaction-confirm-panel ${confirmation.tone === "danger" ? "is-danger" : ""} ${isClosing ? "is-closing" : "is-open"}`}
                    >
                        <h2 id="interaction-confirm-title" className="text-xl font-semibold">{confirmation.title}</h2>
                        <p id="interaction-confirm-message" className="mt-3 whitespace-pre-line text-sm leading-6 text-text-3">{confirmation.message}</p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                ref={cancelRef}
                                type="button"
                                onClick={() => closeConfirmation(false)}
                                className="min-h-11 rounded-[10px] border border-border-strong px-4 text-sm font-medium text-text-1 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => closeConfirmation(true)}
                                className={`min-h-11 rounded-[10px] px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${confirmation.tone === "danger" ? "bg-danger text-danger-foreground hover:bg-danger-strong" : "bg-accent text-ink hover:bg-accent-hover"}`}
                            >
                                {confirmation.confirmLabel}
                            </button>
                        </div>
                    </section>
                </div>
            )}
            {notice && (
                <aside className={`interaction-toast is-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
                    <span>{notice.message}</span>
                    {notice.undoLabel && (
                        <button
                            type="button"
                            onClick={() => void undoNotice()}
                            className="min-h-11 shrink-0 rounded-[8px] px-3 font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        >
                            {notice.undoLabel}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        className="min-h-11 min-w-11 rounded-full text-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        aria-label="Dismiss message"
                    >
                        &times;
                    </button>
                </aside>
            )}
        </>
    );
};

export default InteractionHost;
