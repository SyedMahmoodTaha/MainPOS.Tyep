import { useEffect, useState } from "react";
import { FaPrint, FaReceipt } from "react-icons/fa6";
import { Link } from "react-router-dom";
import { readWebPrinterSettings, saveWebPrinterSettings } from "../utils/orderStorage";
import BackButton from "../components/shared/BackButton";

const Settings = () => {
    const [printers, setPrinters] = useState([]);
    const [settings, setSettings] = useState({
        kitchen: "",
        cashier: "",
        dotsPerLine: { kitchen: 576, cashier: 576 },
        printDarkness: 50,
        logoDarkness: 75,
        printMethod: "direct",
    });
    const [message, setMessage] = useState("");
    const [performanceSettings, setPerformanceSettings] = useState({ disableHardwareAcceleration: false });
    const [performanceMessage, setPerformanceMessage] = useState("");
    const [savingPerformance, setSavingPerformance] = useState(false);
    const [advanced, setAdvanced] = useState(false);

    useEffect(() => {
        if (window.tyepDesktop?.getPerformanceSettings) {
            void window.tyepDesktop.getPerformanceSettings()
                .then(setPerformanceSettings)
                .catch((error) => {
                    console.error("Could not load performance settings:", error);
                    setPerformanceMessage(`Could not load this setting: ${error.message}`);
                });
        }
        const loadSettings = async () => {
            if (window.tyepDesktop) {
                try {
                    const [availablePrinters, savedSettings] = await Promise.all([window.tyepDesktop.getPrinters(), window.tyepDesktop.getPrinterSettings()]);
                    setPrinters(availablePrinters);
                    setSettings(Object.fromEntries(["kitchen", "cashier"].map((destination) => {
                        const value = savedSettings?.[destination] || "";
                        if (value && typeof value === "object" && value.host) return [destination, { type: "ip", host: value.host, port: Number(value.port) || 9100 }];
                        if (typeof value === "string" && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value.trim())) return [destination, { type: "ip", host: value.trim(), port: 9100 }];
                        return [destination, value || ""];
                    }).concat([
                        ["dotsPerLine", savedSettings?.dotsPerLine || { kitchen: 576, cashier: 576 }],
                        ["printDarkness", Number(savedSettings?.printDarkness ?? 50)],
                        ["logoDarkness", Number(savedSettings?.logoDarkness ?? 75)],
                        ["printMethod", savedSettings?.printMethod === "windows" ? "windows" : "direct"],
                    ])));
                    return;
                } catch {
                    setMessage("Could not load installed printers");
                    return;
                }
            }

            const savedSettings = readWebPrinterSettings();
            setSettings(Object.fromEntries(["kitchen", "cashier"].map((destination) => {
                const value = savedSettings?.[destination];
                if (value && typeof value === "object" && value.host) return [destination, { type: "ip", host: value.host, port: Number(value.port) || 9100 }];
                if (typeof value === "string" && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value.trim())) return [destination, { type: "ip", host: value.trim(), port: 9100 }];
                return [destination, value || ""];
            }).concat([
                ["dotsPerLine", savedSettings?.dotsPerLine || { kitchen: 576, cashier: 576 }],
                ["printDarkness", Number(savedSettings?.printDarkness ?? 50)],
                ["logoDarkness", Number(savedSettings?.logoDarkness ?? 75)],
                ["printMethod", savedSettings?.printMethod === "windows" ? "windows" : "direct"],
            ])));
        };

        void loadSettings();
    }, []);

    const savePerformanceSettings = async (disableHardwareAcceleration) => {
        setSavingPerformance(true);
        setPerformanceMessage("");
        try {
            const saved = await window.tyepDesktop.setPerformanceSettings({ disableHardwareAcceleration });
            setPerformanceSettings(saved);
            setPerformanceMessage("Saved. Restart Tyep POS for this change to take effect.");
        } catch (error) {
            console.error("Could not save performance settings:", error);
            setPerformanceMessage(`Could not save this setting: ${error.message}`);
        } finally {
            setSavingPerformance(false);
        }
    };

    const saveSettings = async (event) => {
        event.preventDefault();
        if (window.tyepDesktop) {
            await window.tyepDesktop.setPrinterSettings(settings);
        } else {
            saveWebPrinterSettings(settings);
        }
        setMessage("Printer settings saved");
    };

    return (
        <main className="min-h-screen bg-surface-0 px-4 py-6 text-text-1 sm:px-6">
            <div className="mx-auto max-w-2xl">
            <div className="mb-4 flex items-center gap-3"><BackButton to="/" label="Back to home" /><div><p className="text-[11px] uppercase tracking-[0.16em] text-text-3">Desktop setup</p><h1 className="text-xl font-semibold sm:text-2xl">Printer settings</h1></div></div>
                <form onSubmit={saveSettings} className="rounded-[24px] bg-surface-1 p-6 shadow-lg">
                    <div className="mb-6 flex items-center gap-3"><FaPrint className="text-text-2" /><p className="text-text-3">Choose an installed printer or enter a network printer IP.</p></div>
                    {["kitchen", "cashier"].map((destination) => {
                        const isSaved = Boolean(settings[destination] && (typeof settings[destination] === "object" ? settings[destination].host : settings[destination].trim()));
                        return (
                            <div key={destination} className="mb-5 grid gap-2 text-sm font-medium capitalize text-text-3">
                                <label className="grid gap-2">
                                    {destination} printer
                                    <select
                                        value={typeof settings[destination] === "object" ? "ip" : "system"}
                                        onChange={(event) => setSettings((current) => ({ ...current, [destination]: event.target.value === "ip" ? { type: "ip", host: "", port: 9100 } : "" }))}
                                        className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none focus:border-border-accent"
                                    >
                                        <option value="system">Installed printer</option>
                                        <option value="ip">Network printer IP</option>
                                    </select>
                                </label>
                                {typeof settings[destination] === "object" ? (
                                    <div className="grid grid-cols-[1fr_6rem] gap-2">
                                        <input required placeholder="192.168.1.50" value={settings[destination].host} onChange={(event) => setSettings((current) => ({ ...current, [destination]: { ...current[destination], host: event.target.value.trim() } }))} className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none" />
                                        <input required type="text" inputMode="numeric" placeholder="9100" value={settings[destination].port} onChange={(event) => setSettings((current) => ({ ...current, [destination]: { ...current[destination], port: Number(event.target.value) || 9100 } }))} className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none" />
                                    </div>
                                ) : (
                                    <select value={settings[destination]} onChange={(event) => setSettings((current) => ({ ...current, [destination]: event.target.value }))} className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none">
                                        <option value="">Select installed printer</option>
                                        {printers.map((printer) => <option key={printer.name} value={printer.name}>{printer.displayName || printer.name}</option>)}
                                    </select>
                                )}
                                <label className="grid gap-2">
                                    Dots per line
                                    <select
                                        value={settings.dotsPerLine?.[destination] || 576}
                                        onChange={(event) => setSettings((current) => ({
                                            ...current,
                                            dotsPerLine: { ...current.dotsPerLine, [destination]: Number(event.target.value) },
                                        }))}
                                        className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none"
                                    >
                                        <option value={576}>576 dots — 80 mm mode</option>
                                        <option value={512}>512 dots — narrower 80 mm mode</option>
                                        <option value={384}>384 dots — 58 mm mode</option>
                                    </select>
                                    <span className="text-xs font-normal">Use 576 for most 80 mm printers, or 384 for 58 mm printers.</span>
                                </label>
                                {!isSaved && <p className="text-sm font-semibold text-danger">No bill printer chosen. Select one and press Save</p>}
                            </div>
                        );
                    })}
                    <details open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)} className="mt-4 rounded-[12px] border border-border p-4">
                        <summary className="cursor-pointer font-semibold">Advanced</summary>
                        <label className="mt-3 grid gap-2 text-sm text-text-3">
                            Print method
                            <select value={settings.printMethod} onChange={(event) => setSettings((current) => ({ ...current, printMethod: event.target.value }))} className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1">
                                <option value="direct">Direct (recommended)</option>
                                <option value="windows">Windows driver</option>
                            </select>
                        </label>
                        {window.tyepDesktop?.getPerformanceSettings && (
                            <fieldset className="mt-4 rounded-[12px] border border-border p-3">
                                <legend className="px-1 text-sm font-semibold text-text-2">Performance</legend>
                                <label className="flex min-h-11 items-center gap-3 text-sm text-text-2">
                                    <input
                                        type="checkbox"
                                        checked={performanceSettings.disableHardwareAcceleration}
                                        disabled={savingPerformance}
                                        onChange={(event) => void savePerformanceSettings(event.target.checked)}
                                        className="size-4"
                                    />
                                    Disable hardware acceleration
                                </label>
                                <p className="mt-1 text-xs text-text-3">Try this if the screen flickers or feels slow. Restart Tyep POS to apply it.</p>
                                {performanceMessage && <p className="mt-2 text-sm text-text-3" role="status">{performanceMessage}</p>}
                            </fieldset>
                        )}
                        <label className="mt-4 grid gap-2 text-sm text-text-3">
                            Print darkness: {settings.printDarkness}
                            <input type="range" min="0" max="100" value={settings.printDarkness} onChange={(event) => setSettings((current) => ({ ...current, printDarkness: Number(event.target.value) }))} />
                            <span className="text-xs">This changes the software's black-and-white conversion. Printer hardware density is controlled by DIP switch SW-3.</span>
                        </label>
                        <label className="mt-4 grid gap-2 text-sm text-text-3">
                            Logo darkness: {settings.logoDarkness}
                            <input type="range" min="0" max="100" value={settings.logoDarkness} onChange={(event) => setSettings((current) => ({ ...current, logoDarkness: Number(event.target.value) }))} />
                            <span className="text-xs">Thermal printers turn PNGs into black dots. Use a simple logo with a transparent or white background; this setting adjusts gray details but cannot remove a solid background.</span>
                        </label>
                    </details>
                    <Link to="/bill-printing-preferences" className="mt-6 flex items-center gap-3 rounded-[14px] border border-border bg-surface-0 px-4 py-4 text-sm font-semibold text-text-1 transition-colors hover:bg-surface-2"><FaReceipt className="text-text-2" /><span><span className="block">Bill printing preference</span><span className="mt-1 block text-xs font-normal text-text-3">Choose the bill layout</span></span></Link>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row"><button type="submit" className="rounded-[12px] bg-accent px-5 py-3 font-semibold text-ink hover:bg-accent-hover">Save printer settings</button></div>
                    {message && <p className={`mt-4 text-sm ${message.startsWith("Could not") ? "text-danger" : "text-success-text"}`} role={message.startsWith("Could not") ? "alert" : "status"}>{message}</p>}
                </form>
            </div>
        </main>
    );
};

export default Settings;
