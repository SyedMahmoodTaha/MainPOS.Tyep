import { useEffect, useState } from "react";
import { FaArrowLeft, FaCopy } from "react-icons/fa6";
import { Link, useLocation } from "react-router-dom";
import { requestConfirmation } from "../utils/interactions";

const Version = () => {
    const location = useLocation();
    const backPath = location.state?.from || "/more-settings";
    const [appInfo, setAppInfo] = useState(null);
    const [updateState, setUpdateState] = useState({ status: "idle" });
    const [lastCheckedAt, setLastCheckedAt] = useState(null);
    const [updateBusy, setUpdateBusy] = useState(false);
    const [copyMessage, setCopyMessage] = useState("");

    useEffect(() => {
        if (!window.tyepDesktop) return undefined;
        let active = true;
        void window.tyepDesktop.getAppInfo().then((info) => {
            if (active) setAppInfo(info);
        }).catch(() => {});
        void window.tyepDesktop.getUpdateState().then((state) => {
            if (active) {
                setUpdateState(state);
                setLastCheckedAt(state.lastCheckedAt || null);
            }
        }).catch(() => {});
        const stop = window.tyepDesktop.onUpdateStatus?.((state) => {
            if (!active) return;
            setUpdateState((current) => ({ ...current, ...state }));
            if (state.status === "checking") setLastCheckedAt(new Date().toISOString());
        });
        return () => {
            active = false;
            stop?.();
        };
    }, []);

    const checkForUpdates = async () => {
        if (!window.tyepDesktop) return;
        setUpdateBusy(true);
        setUpdateState((current) => ({ ...current, status: "checking" }));
        try {
            const result = await window.tyepDesktop.checkForUpdates();
            if (result?.supported === false) setUpdateState({ status: "unpackaged" });
            setLastCheckedAt(new Date().toISOString());
        } catch (error) {
            setUpdateState({ status: "error", reason: error?.message || "Could not check for updates." });
        } finally {
            setUpdateBusy(false);
        }
    };

    const downloadUpdate = async () => {
        setUpdateBusy(true);
        try {
            await window.tyepDesktop.downloadUpdate();
        } catch (error) {
            setUpdateState({ status: "error", reason: error?.message || "Could not download the update." });
        } finally {
            setUpdateBusy(false);
        }
    };

    const installUpdate = async () => {
        const confirmed = await requestConfirmation({
            title: "Install the update now?",
            message: "Restart Tyep only after all orders and sales are saved. Update the host and client together.",
            confirmLabel: "Restart and install",
            tone: "neutral",
        });
        if (!confirmed) return;
        setUpdateBusy(true);
        try {
            await window.tyepDesktop.installUpdate();
        } catch (error) {
            setUpdateState({ status: "error", reason: error?.message || "Could not install the update." });
        } finally {
            setUpdateBusy(false);
        }
    };

    const copyDetails = async () => {
        const details = [
            `App: ${appInfo?.appName || "Tyep"}`,
            `Version: ${appInfo?.appVersion || "-"}`,
            `Electron: ${appInfo?.electronVersion || "-"}`,
            `Chrome: ${appInfo?.chromeVersion || "-"}`,
            `Node: ${appInfo?.nodeVersion || "-"}`,
            `Platform: ${appInfo?.platform || "-"}`,
            `Architecture: ${appInfo?.arch || "-"}`,
            `Build date: ${appInfo?.buildDate || "Not recorded"}`,
            `Commit: ${appInfo?.commit || "Not recorded"}`,
            `Sync mode: ${appInfo?.syncMode || "-"}`,
            `Data folder: ${appInfo?.userDataPath || "-"}`,
            `Database schema: ${appInfo?.databaseSchemaVersion || "-"}`,
            `Build type: ${appInfo?.packaged ? "Installed" : "Development"}`,
        ].join("\n");
        try {
            await navigator.clipboard.writeText(details);
            setCopyMessage("Details copied");
        } catch {
            setCopyMessage("Could not copy details");
        }
    };

    const updateStatusText = () => {
        if (appInfo && appInfo.packaged === false) return "Updates only work in the installed app";
        if (updateState.status === "checking") return "Checking for updates...";
        if (updateState.status === "available") return `Update available: v${updateState.version}`;
        if (updateState.status === "downloading") return `Downloading... ${Math.round(updateState.percent || 0)}%`;
        if (updateState.status === "downloaded") return "Update ready, restart to install";
        if (updateState.status === "error") return `Couldn't check for updates (${updateState.reason || "Unknown error"})`;
        if (updateState.status === "up-to-date") return "You are up to date";
        return "Not checked yet";
    };

    return (
        <main className="min-h-screen bg-surface-0 px-4 py-6 text-text-1 sm:px-6">
            <div className="mx-auto max-w-3xl">
                <div className="mb-8 flex items-center gap-4">
                    <Link to={backPath} className="rounded-full p-3 text-text-2 transition-colors hover:bg-accent hover:text-ink" aria-label="Back to More Settings">
                        <FaArrowLeft />
                    </Link>
                    <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-text-3">Tyep POS</p>
                        <h1 className="text-3xl font-semibold">Version</h1>
                    </div>
                </div>

                <section className="rounded-[20px] bg-surface-1 p-5">
                    <p className="text-sm text-text-3">{appInfo?.appName || "Tyep"}</p>
                    <p className="mt-1 text-2xl font-semibold">v{appInfo?.appVersion || "-"}</p>
                    <p className="mt-4 rounded-[10px] bg-surface-0 px-3 py-3 text-sm" role="status">{updateStatusText()}</p>
                    <p className="mt-2 text-xs text-text-3">Last checked: {lastCheckedAt ? new Date(lastCheckedAt).toLocaleString() : "Never"}</p>

                    <button type="button" onClick={() => void checkForUpdates()} disabled={updateBusy || (appInfo && appInfo.packaged === false)} className="mt-4 rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-50">
                        Check for updates
                    </button>

                    {updateState.status === "available" && (
                        <div className="mt-4 rounded-[10px] border border-border-strong p-4">
                            <p className="font-semibold">New version: v{updateState.version}</p>
                            {updateState.releaseNotes && <p className="mt-2 whitespace-pre-wrap text-sm text-text-2">{String(updateState.releaseNotes).replace(/<[^>]+>/g, "")}</p>}
                            <button type="button" onClick={() => void downloadUpdate()} disabled={updateBusy} className="mt-3 rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50">Download and install</button>
                        </div>
                    )}
                    {updateState.status === "downloading" && <p className="mt-4 text-sm text-text-3">Downloading update. You can keep using Tyep while it downloads.</p>}
                    {updateState.status === "downloaded" && (
                        <button type="button" onClick={() => void installUpdate()} disabled={updateBusy} className="mt-4 rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50">Restart and install</button>
                    )}
                </section>

                <section className="mt-6 rounded-[20px] bg-surface-1 p-5">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-lg font-semibold">Technical details</h2>
                        <button type="button" onClick={() => void copyDetails()} className="inline-flex items-center gap-2 rounded-[8px] border border-border-strong px-3 py-1.5 text-xs font-semibold text-text-2">
                            <FaCopy /> Copy details
                        </button>
                    </div>
                    {copyMessage && <p className="mt-2 text-xs text-text-3" role="status">{copyMessage}</p>}
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                        {[
                            ["Electron", appInfo?.electronVersion],
                            ["Chrome", appInfo?.chromeVersion],
                            ["Node", appInfo?.nodeVersion],
                            ["Platform", appInfo?.platform],
                            ["Architecture", appInfo?.arch],
                            ["Build date", appInfo?.buildDate || "Not recorded"],
                            ["Commit", appInfo?.commit || "Not recorded"],
                            ["Sync mode", appInfo?.syncMode],
                            ["Data folder", appInfo?.userDataPath],
                            ["Database schema", appInfo?.databaseSchemaVersion],
                            ["Build type", appInfo?.packaged ? "Installed" : "Development"],
                        ].map(([label, value]) => (
                            <div key={label} className="rounded-[8px] bg-surface-0 px-3 py-2">
                                <dt className="text-xs text-text-3">{label}</dt>
                                <dd className="mt-1 break-all">{value || "-"}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            </div>
        </main>
    );
};

export default Version;
