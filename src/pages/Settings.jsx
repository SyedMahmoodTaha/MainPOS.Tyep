import { useEffect, useState } from "react";
import { FaArrowLeft, FaPrint, FaReceipt } from "react-icons/fa6";
import { Link } from "react-router-dom";
import { createPrinterTestSheet } from "../utils/printerTestSheet";
import { printOrder, readWebPrinterSettings, saveWebPrinterSettings } from "../utils/orderStorage";

const testBill = {
    orderNumber: "TEST-001",
    orderType: "Parcel",
    orderDetails: { customerName: "Printer Test", phone: "9000000000" },
    cart: [
        { id: "test-1", name: "Mango Lassi", quantity: 1, price: 90 },
        { id: "test-2", name: "Veg Sandwich", quantity: 2, price: 120 },
        { id: "test-3", name: "French Fries", quantity: 1, price: 70 },
    ],
    charges: {},
    subtotal: 400,
    total: 400,
    createdAt: "2026-01-15T12:00:00",
};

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
    const [advanced, setAdvanced] = useState(false);
    const [failedTestDestination, setFailedTestDestination] = useState("");
    const [failedTestAction, setFailedTestAction] = useState("bill");

    useEffect(() => {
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

    const saveSettings = async (event) => {
        event.preventDefault();
        if (window.tyepDesktop) {
            await window.tyepDesktop.setPrinterSettings(settings);
        } else {
            saveWebPrinterSettings(settings);
        }
        setMessage("Printer settings saved");
    };

    const printTestBill = async (destination = "cashier") => {
        setFailedTestAction("bill");
        const selectedPrinter = settings[destination];
        if (!selectedPrinter || (typeof selectedPrinter === "object" && !selectedPrinter.host)) {
            setFailedTestDestination(destination);
            setMessage(`No bill printer chosen. Select the ${destination} printer and press Save`);
            return;
        }
        try {
            if (window.tyepDesktop) {
                await window.tyepDesktop.setPrinterSettings(settings);
            } else {
                saveWebPrinterSettings(settings);
            }
            setFailedTestDestination("");
            setMessage(`Sending test bill to the ${destination} printer...`);
            const printed = await printOrder(testBill, destination, { includeKitchenCopy: false });
            setMessage(printed ? `Test bill sent to the ${destination} printer` : "Test bill could not be printed");
        } catch (error) {
            console.error("Could not print test bill", error);
            setFailedTestDestination(destination);
            setFailedTestAction("bill");
            setMessage(`Could not print test bill: ${error.message}`);
        }
    };

    const openLastPrintPicture = async () => {
        try {
            if (!window.tyepDesktop?.openLastPrintPicture) {
                throw new Error("Open the desktop app to view saved printer pictures.");
            }
            await window.tyepDesktop.openLastPrintPicture();
            setMessage("Opened the latest saved printer picture");
        } catch (error) {
            setMessage(error.message || "Could not open the saved printer picture");
        }
    };

    const printTestSheet = async () => {
        setFailedTestAction("sheet");
        if (!window.tyepDesktop?.printOrder) {
            setMessage("The test sheet can be printed from the installed desktop app.");
            return;
        }
        const selectedPrinter = settings.cashier;
        if (!selectedPrinter || (typeof selectedPrinter === "object" && !selectedPrinter.host)) {
            setFailedTestDestination("cashier");
            setMessage("No cashier printer chosen. Select one and press Save.");
            return;
        }
        try {
            await window.tyepDesktop.setPrinterSettings(settings);
            const saved = await window.tyepDesktop.getPrinterSettings();
            const templateId = saved.selectedBillTemplateIds?.cashier || "classic";
            const template = saved.billTemplates?.find((entry) => entry.id === templateId);
            const paperWidth = Number(template?.paperWidth) === 58 ? 58 : 80;
            setFailedTestDestination("");
            setMessage("Sending printer test sheet...");
            await window.tyepDesktop.printOrder({
                html: createPrinterTestSheet(paperWidth),
                order: testBill,
                destination: "cashier",
                templateDestination: "cashier",
                paperWidth,
            });
            setMessage("Printer test sheet sent");
        } catch (error) {
            console.error("Could not print the printer test sheet", error);
            setFailedTestDestination("cashier");
            setFailedTestAction("sheet");
            setMessage(`Could not print the printer test sheet: ${error.message}`);
        }
    };

    return (
        <main className="min-h-screen bg-[#1f1f1f] px-4 py-6 text-[#f5f5f5] sm:px-6">
            <div className="mx-auto max-w-2xl">
                <div className="mb-8 flex items-center gap-4"><Link to="/" className="rounded-full p-3 text-[#d3d3d3] hover:bg-[#d3d3d3] hover:text-[#1a1a1a]" aria-label="Back to home"><FaArrowLeft /></Link><div><p className="text-sm uppercase tracking-[0.2em] text-[#ababab]">Desktop setup</p><h1 className="text-3xl font-semibold">Printer settings</h1></div></div>
                <form onSubmit={saveSettings} className="rounded-[24px] bg-[#2a2a2a] p-6 shadow-lg">
                    <div className="mb-6 flex items-center gap-3"><FaPrint className="text-[#d3d3d3]" /><p className="text-[#ababab]">Choose an installed printer or enter a network printer IP.</p></div>
                    {["kitchen", "cashier"].map((destination) => {
                        const isSaved = Boolean(settings[destination] && (typeof settings[destination] === "object" ? settings[destination].host : settings[destination].trim()));
                        return (
                            <div key={destination} className="mb-5 grid gap-2 text-sm font-medium capitalize text-[#ababab]">
                                <label className="grid gap-2">
                                    {destination} printer
                                    <select
                                        value={typeof settings[destination] === "object" ? "ip" : "system"}
                                        onChange={(event) => setSettings((current) => ({ ...current, [destination]: event.target.value === "ip" ? { type: "ip", host: "", port: 9100 } : "" }))}
                                        className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none focus:border-[#d3d3d3]"
                                    >
                                        <option value="system">Installed printer</option>
                                        <option value="ip">Network printer IP</option>
                                    </select>
                                </label>
                                {typeof settings[destination] === "object" ? (
                                    <div className="grid grid-cols-[1fr_6rem] gap-2">
                                        <input required placeholder="192.168.1.50" value={settings[destination].host} onChange={(event) => setSettings((current) => ({ ...current, [destination]: { ...current[destination], host: event.target.value.trim() } }))} className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none" />
                                        <input required type="text" inputMode="numeric" placeholder="9100" value={settings[destination].port} onChange={(event) => setSettings((current) => ({ ...current, [destination]: { ...current[destination], port: Number(event.target.value) || 9100 } }))} className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none" />
                                    </div>
                                ) : (
                                    <select value={settings[destination]} onChange={(event) => setSettings((current) => ({ ...current, [destination]: event.target.value }))} className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none">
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
                                        className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none"
                                    >
                                        <option value={576}>576 dots — 80 mm mode</option>
                                        <option value={512}>512 dots — narrower 80 mm mode</option>
                                        <option value={384}>384 dots — 58 mm mode</option>
                                    </select>
                                    <span className="text-xs font-normal">Use 576 for most 80 mm printers. Match this to the printer's self-test.</span>
                                </label>
                                {!isSaved && <p className="text-sm font-semibold text-[#f08080]">No bill printer chosen. Select one and press Save</p>}
                                <button type="button" onClick={() => void printTestBill(destination)} className="w-fit rounded-[10px] border border-[#555] px-4 py-2 text-sm font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a]">Print test bill for {destination}</button>
                            </div>
                        );
                    })}
                    <details open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)} className="mt-4 rounded-[12px] border border-[#444] p-4">
                        <summary className="cursor-pointer font-semibold">Advanced</summary>
                        <label className="mt-3 grid gap-2 text-sm text-[#ababab]">
                            Print method
                            <select value={settings.printMethod} onChange={(event) => setSettings((current) => ({ ...current, printMethod: event.target.value }))} className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5]">
                                <option value="direct">Direct (recommended)</option>
                                <option value="windows">Windows driver</option>
                            </select>
                        </label>
                        <label className="mt-4 grid gap-2 text-sm text-[#ababab]">
                            Print darkness: {settings.printDarkness}
                            <input type="range" min="0" max="100" value={settings.printDarkness} onChange={(event) => setSettings((current) => ({ ...current, printDarkness: Number(event.target.value) }))} />
                            <span className="text-xs">This changes the software's black-and-white conversion. Printer hardware density is controlled by DIP switch SW-3.</span>
                        </label>
                        <label className="mt-4 grid gap-2 text-sm text-[#ababab]">
                            Logo darkness: {settings.logoDarkness}
                            <input type="range" min="0" max="100" value={settings.logoDarkness} onChange={(event) => setSettings((current) => ({ ...current, logoDarkness: Number(event.target.value) }))} />
                            <span className="text-xs">Thermal printers turn PNGs into black dots. Use a simple logo with a transparent or white background; this setting adjusts gray details but cannot remove a solid background.</span>
                        </label>
                    </details>
                    <details className="mt-4 rounded-[12px] border border-[#444] p-4">
                        <summary className="cursor-pointer font-semibold">Printer diagnosis (ATPOS HL300)</summary>
                        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#ababab]">
                            <li>Turn the printer off. Hold FEED while turning it on; release FEED after about five seconds. Keep the self-test slip and check its printing width and density.</li>
                            <li>On the bottom switches, SW-3 ON means high density. SW-6 ON is the 80 mm mode. SW-5 selects 42 or 48 characters per line; use the manual and self-test to identify the selected value.</li>
                            <li>For Direct printing, select the correct Windows printer entry. “Generic / Text Only” is acceptable; the vendor graphics driver is not required.</li>
                            <li>If nothing prints, check that the printer is online, the selected Windows port is correct, and there are no duplicate printer entries.</li>
                        </ol>
                    </details>
                    <button type="button" onClick={() => void openLastPrintPicture()} className="mt-4 rounded-[12px] border border-[#555] px-4 py-3 text-sm font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a]">Open last printed bill picture</button>
                    <button type="button" onClick={() => void printTestSheet()} className="mt-3 rounded-[12px] border border-[#555] px-4 py-3 text-sm font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a]">Print test sheet</button>
                    <Link to="/bill-printing-preferences" className="mt-6 flex items-center gap-3 rounded-[14px] border border-[#444] bg-[#1f1f1f] px-4 py-4 text-sm font-semibold text-[#f5f5f5] transition-colors hover:bg-[#3a3a3a]"><FaReceipt className="text-[#d3d3d3]" /><span><span className="block">Bill printing preference</span><span className="mt-1 block text-xs font-normal text-[#ababab]">Choose the bill layout</span></span></Link>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row"><button type="submit" className="rounded-[12px] bg-[#d3d3d3] px-5 py-3 font-semibold text-[#1a1a1a] hover:bg-white">Save printer settings</button></div>
                    {message && <p className={`mt-4 text-sm ${failedTestDestination ? "text-[#f08080]" : "text-[#a7d7a7]"}`}>{message}</p>}
                    {failedTestDestination && <button type="button" onClick={() => void (failedTestAction === "sheet" ? printTestSheet() : printTestBill(failedTestDestination))} className="mt-3 rounded-[12px] border border-[#f08080] px-4 py-2 text-sm font-semibold text-[#f08080]">Retry print</button>}
                </form>
            </div>
        </main>
    );
};

export default Settings;
