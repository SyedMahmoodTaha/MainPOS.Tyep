import { Component } from "react";

class ScreenErrorBoundary extends Component {
    state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, info) {
        void window.tyepDesktop?.logRendererError({
            source: "react-error-boundary",
            message: error?.message || String(error),
            stack: `${error?.stack || ""}\n${info?.componentStack || ""}`,
        }).catch((logError) => console.error("Could not save the screen error log:", logError));
    }

    render() {
        if (!this.state.hasError) return this.props.children;
        return (
            <main className="flex min-h-screen items-center justify-center bg-surface-0 px-4 py-8 text-text-1">
                <section className="w-full max-w-lg rounded-2xl border border-border-danger bg-surface-1 p-6 text-center shadow-lg">
                    <h1 className="text-xl font-bold">Something went wrong on this screen, your orders are safe</h1>
                    <p className="mt-2 text-sm text-text-3">Reload this screen to try again. Your saved orders have not been changed.</p>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="mt-5 min-h-11 rounded-xl bg-accent px-5 font-semibold text-ink"
                    >
                        Reload
                    </button>
                </section>
            </main>
        );
    }
}

export default ScreenErrorBoundary;
