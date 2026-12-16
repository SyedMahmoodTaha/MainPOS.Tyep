import { useEffect, useState } from "react";
import { FaArrowLeft, FaBolt, FaCopy } from "react-icons/fa6";
import { Link } from "react-router-dom";
import { getCurrentUser } from "../utils/auth";
import { quickActionOptions, readQuickActionIds } from "../utils/quickActions";

const MoreSettings = () => {
    const role = getCurrentUser()?.role;
    const [appInfo, setAppInfo] = useState(null);
    const [updateState, setUpdateState] = useState({ status: "idle" });
    const [lastCheckedAt, setLastCheckedAt] = useState(null);
    const [updateBusy, setUpdateBusy] = useState(false);
    const [copyMessage, setCopyMessage] = useState("");
    const selectedIds = readQuickActionIds();
    const options = quickActionOptions.filter(({ id, roles }) => (
        !selectedIds.includes(id) && (!roles || roles.includes(role))
    ));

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
        if (!window.confirm("Restart Tyep and install the update now? Do this only after all orders and sales are saved. Update the host and client together.")) return;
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
        <main className="min-h-screen bg-[#1f1f1f] px-4 py-6 text-[#f5f5f5] sm:px-6">
            <div className="mx-auto max-w-6xl">
                <div className="mb-8 flex items-center gap-4">
                    <Link to="/" className="rounded-full p-3 text-[#d3d3d3] transition-colors hover:bg-[#d3d3d3] hover:text-[#1a1a1a]" aria-label="Back to home">
                        <FaArrowLeft />
                    </Link>
                    <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-[#ababab]">{role || "POS"} options</p>
                        <h1 className="text-3xl font-semibold">More Settings</h1>
                    </div>
                </div>
                <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Link to="/quick-action-settings" state={{ from: "/more-settings" }} className="flex items-start gap-4 rounded-[20px] bg-[#2a2a2a] p-5 transition-colors hover:bg-[#353535] focus:outline-none focus:ring-2 focus:ring-[#d3d3d3]">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#3a3a3a] text-[#d3d3d3]">
                            <FaBolt className="size-5" />
                        </span>
                        <span>
                            <span className="block font-semibold">Quick Action Settings</span>
                            <span className="mt-1 block text-sm text-[#ababab]">Choose shortcuts for the home screen</span>
                        </span>
                    </Link>
                </div>
                <section className="mb-6 rounded-[20px] bg-[#2a2a2a] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-semibold">Version</h2>
                            <p className="mt-1 text-sm text-[#ababab]">{appInfo?.appName || "Tyep"} · v{appInfo?.appVersion || "-"}</p>
                        </div>
                        <button type="button" onClick={() => void checkForUpdates()} disabled={updateBusy || (appInfo && appInfo.packaged === false)} className="rounded-[10px] bg-[#d3d3d3] px-4 py-2 text-sm font-semibold text-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-50">
                            Check for updates
                        </button>
                    </div>
                    <p className="mt-4 rounded-[10px] bg-[#1f1f1f] px-3 py-2 text-sm" role="status">{updateStatusText()}</p>
                    <p className="mt-2 text-xs text-[#ababab]">Last checked: {lastCheckedAt ? new Date(lastCheckedAt).toLocaleString() : "Never"}</p>
                    {updateState.status === "available" && (
                        <div className="mt-3 rounded-[10px] border border-[#555] p-3">
                            <p className="font-semibold">New version: v{updateState.version}</p>
                            {updateState.releaseNotes && <p className="mt-2 whitespace-pre-wrap text-sm text-[#d3d3d3]">{String(updateState.releaseNotes).replace(/<[^>]+>/g, "")}</p>}
                            <button type="button" onClick={() => void downloadUpdate()} disabled={updateBusy} className="mt-3 rounded-[10px] bg-[#d3d3d3] px-4 py-2 text-sm font-semibold text-[#1a1a1a] disabled:opacity-50">Download and install</button>
                        </div>
                    )}
                    {updateState.status === "downloading" && <p className="mt-3 text-sm text-[#ababab]">Downloading update. You can keep using Tyep while it downloads.</p>}
                    {updateState.status === "downloaded" && (
                        <button type="button" onClick={() => void installUpdate()} disabled={updateBusy} className="mt-3 rounded-[10px] bg-[#d3d3d3] px-4 py-2 text-sm font-semibold text-[#1a1a1a] disabled:opacity-50">Restart and install</button>
                    )}
                    <div className="mt-5 border-t border-[#444] pt-4">
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="font-semibold">Technical details</h3>
                            <button type="button" onClick={() => void copyDetails()} className="inline-flex items-center gap-2 rounded-[8px] border border-[#555] px-3 py-1.5 text-xs font-semibold text-[#d3d3d3]">
                                <FaCopy /> Copy details
                            </button>
                        </div>
                        {copyMessage && <p className="mt-2 text-xs text-[#ababab]" role="status">{copyMessage}</p>}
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
                                <div key={label} className="rounded-[8px] bg-[#1f1f1f] px-3 py-2">
                                    <dt className="text-xs text-[#ababab]">{label}</dt>
                                    <dd className="mt-1 break-all">{value || "-"}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </section>
                <h2 className="mb-3 text-xl font-semibold">More Settings</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {options.map(({ label, description, icon: Icon, path }) => (
                        <Link key={label} to={path} state={{ from: "/more-settings" }} className="flex items-start gap-4 rounded-[20px] bg-[#2a2a2a] p-5 transition-colors hover:bg-[#353535] focus:outline-none focus:ring-2 focus:ring-[#d3d3d3]">
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#3a3a3a] text-[#d3d3d3]">
                                <Icon className="size-5" />
                            </span>
                            <span>
                                <span className="block font-semibold">{label}</span>
                                <span className="mt-1 block text-sm text-[#ababab]">{description}</span>
                            </span>
                        </Link>
                    ))}
                </div>
            </div>
        </main>
    );
};

export default MoreSettings;
