import { FaArrowLeft } from "react-icons/fa6";
import { FaEye, FaFloppyDisk, FaPrint } from "react-icons/fa6";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { completeOrderWithInventory, getUnprintedKotItems, printOrder, printTableTransfer, readOrders, recordKotPrint, updateOrder } from "../utils/orderStorage";
import { readTablesAsync } from "../utils/catalog";

const formatElapsed = (createdAt, now) => {
    const elapsedSeconds = Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 1000));
    if (!Number.isFinite(elapsedSeconds)) return "--:--:--";
    const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
    const seconds = String(elapsedSeconds % 60).padStart(2, "0");
    return `${hours}:${minutes}:${seconds}`;
};

const formatMoneyPaise = (amountPaise) => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
}).format(amountPaise / 100);

const Tables = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const backPath = location.state?.from || "/";
    const [orders, setOrders] = useState(readOrders);
    const [tables, setTables] = useState([]);
    const [settleOrder, setSettleOrder] = useState(null);
    const [paidAmount, setPaidAmount] = useState("");
    const [settlementMessage, setSettlementMessage] = useState("");
    const [isSettling, setIsSettling] = useState(false);
    const [transferOrder, setTransferOrder] = useState(null);
    const [targetTable, setTargetTable] = useState("");
    const [transferMessage, setTransferMessage] = useState("");
    const [isTransferring, setIsTransferring] = useState(false);
    const [printingOrderId, setPrintingOrderId] = useState(null);
    const [kotMessage, setKotMessage] = useState("");
    const [splitMode, setSplitMode] = useState("none");
    const [splitCount, setSplitCount] = useState(2);
    const [splitPercentages, setSplitPercentages] = useState(["50", "50"]);
    const [itemAssignments, setItemAssignments] = useState({});
    const [now, setNow] = useState(Date.now);
    const handledSettlementId = useRef(null);

    const openSettlement = (order) => {
        setSettleOrder(order);
        setPaidAmount("");
        setSettlementMessage("");
        setSplitMode("none");
        setSplitCount(2);
        setSplitPercentages(["50", "50"]);
        setItemAssignments({});
    };

    useEffect(() => {
        readTablesAsync().then(setTables);
    }, []);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        const refreshOrders = () => setOrders(readOrders());
        const refreshTables = () => readTablesAsync().then(setTables);
        window.addEventListener("tyep-orders-updated", refreshOrders);
        window.addEventListener("storage", refreshOrders);
        window.addEventListener("tyep-catalog-updated", refreshTables);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("tyep-orders-updated", refreshOrders);
            window.removeEventListener("storage", refreshOrders);
            window.removeEventListener("tyep-catalog-updated", refreshTables);
        };
    }, []);

    useEffect(() => {
        const settlementId = location.state?.settleOrderId;
        if (!settlementId || handledSettlementId.current === settlementId) return;

        const settlementOrder = orders.find((order) => order.id === settlementId && order.status !== "completed");
        if (settlementOrder) {
            handledSettlementId.current = settlementId;
            openSettlement(settlementOrder);
            navigate(location.pathname, { replace: true, state: { ...location.state, settleOrderId: null } });
        }
    }, [location.state?.settleOrderId, orders]);

    const occupiedTables = new Set(orders
        .filter((order) => order.orderType === "Table" && order.status !== "completed" && order.orderDetails?.tableNumber)
        .map((order) => order.orderDetails.tableNumber));
    const visibleTables = [...new Set([...tables, ...occupiedTables])];

    const orderForTable = (table) => orders.find((order) => order.orderType === "Table" && order.status !== "completed" && order.orderDetails?.tableNumber === table);
    const openTableOrder = (table) => {
        const order = orderForTable(table);
        if (order) {
            openOrderView(order);
            return;
        }
        navigate("/new-order", { state: { from: "/Tables", tableNumber: table } });
    };
    const openOrderView = (order) => navigate("/new-order", { state: { from: "/Tables", existingOrder: order } });
    const printNewKotItems = async (order) => {
        if (printingOrderId === order.id) return;
        const items = getUnprintedKotItems(order);
        if (!items.length) {
            setKotMessage("There are no new items to print for this table.");
            return;
        }
        setPrintingOrderId(order.id);
        setKotMessage("");
        const kotOrder = {
            ...order,
            cart: items,
            subtotal: items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0),
            total: items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0),
            createdAt: new Date().toISOString(),
        };
        try {
            const printed = await printOrder(kotOrder, "kitchen");
            if (!printed) return;
            recordKotPrint(order, items);
            updateOrder(order.id, { status: "kot" });
            setOrders(readOrders());
        } catch (error) {
            console.error("Could not print new table KOT items:", error);
            setKotMessage("Could not print the new items. Please try again.");
        } finally {
            setPrintingOrderId(null);
        }
    };
    const availableTransferTables = visibleTables.filter((table) => (
        table !== transferOrder?.orderDetails?.tableNumber && !occupiedTables.has(table)
    ));
    const moveTableOrder = async () => {
        if (!transferOrder || !targetTable || isTransferring) return;
        const fromTable = transferOrder.orderDetails?.tableNumber;
        const latestOrders = readOrders();
        const currentOrder = latestOrders.find((order) => order.id === transferOrder.id && order.status !== "completed");
        const destinationOccupied = latestOrders.some((order) => (
            order.id !== transferOrder.id
            && order.orderType === "Table"
            && order.status !== "completed"
            && order.orderDetails?.tableNumber === targetTable
        ));
        if (!currentOrder || !fromTable || destinationOccupied) {
            setTransferMessage("This table order changed. Refresh the table list and try again.");
            return;
        }

        setIsTransferring(true);
        setTransferMessage("");
        try {
            const printed = await printTableTransfer(transferOrder, fromTable, targetTable);
            if (!printed) {
                setTransferMessage("Transfer slip was not printed. The order has not been moved.");
                return;
            }
            updateOrder(transferOrder.id, {
                orderType: "Table",
                orderDetails: { ...(currentOrder.orderDetails || {}), tableNumber: targetTable },
                temporaryTable: !tables.includes(targetTable),
                updatedAt: new Date().toISOString(),
            });
            setTransferOrder(null);
            setTargetTable("");
            setOrders(readOrders());
        } catch (error) {
            console.error("Could not move table order", error);
            setTransferMessage("Could not move this order. Please try again.");
        } finally {
            setIsTransferring(false);
        }
    };
    const saveAndPrintBill = async () => {
        if (!settleOrder || isSettling) return;
        if (!canSaveSplit) {
            setSettlementMessage("Percentages must add up to 100%.");
            return;
        }
        setIsSettling(true);
        setSettlementMessage("");
        try {
            const printed = await printOrder(settleOrder, "cashier");
            if (!printed) return;
            const savedOrder = updateOrder(settleOrder.id, {
                status: "saved",
                billSavedAt: new Date().toISOString(),
                billSplit: {
                    mode: splitMode,
                    shares: splitShares,
                    customerPaidPaise: Math.round((Number(paidAmount) || 0) * 100),
                },
            });
            if (!savedOrder) {
                setSettlementMessage("This table order could not be found. Refresh the table list and try again.");
                return;
            }
            setOrders(readOrders());
            setSettleOrder(null);
            setPaidAmount("");
        } catch (error) {
            console.error("Could not save and print the table bill:", error);
            setSettlementMessage(`Could not save and print this bill: ${error.message}`);
        } finally {
            setIsSettling(false);
        }
    };
    const releaseTable = async (order) => {
        if (isSettling) return;
        setIsSettling(true);
        try {
            const result = await completeOrderWithInventory(order.id);
            if (!result.ok) {
                setSettleOrder(order);
                setSettlementMessage(result.reason);
                return;
            }
            setOrders(readOrders());
            setSettleOrder(null);
            setPaidAmount("");
        } catch (error) {
            console.error("Could not release the settled table:", error);
            setSettleOrder(order);
            setSettlementMessage(`Could not release this table: ${error.message}`);
        } finally {
            setIsSettling(false);
        }
    };
    const changeDue = Math.max(0, (Number(paidAmount) || 0) - (settleOrder?.total || 0));
    const billTotalPaise = Math.round(Number(settleOrder?.total || 0) * 100);
    const splitPeopleCount = Math.max(2, Math.min(12, Number(splitCount) || 2));
    const percentages = splitPercentages.map((percentage) => Number(percentage));
    const percentagesValid = percentages.length >= 2
        && percentages.every((percentage) => Number.isFinite(percentage) && percentage > 0)
        && Math.abs(percentages.reduce((sum, percentage) => sum + percentage, 0) - 100) < 0.001;
    const splitShares = (() => {
        if (splitMode === "percentage") {
            let remainingPaise = billTotalPaise;
            return percentages.map((percentage, index) => {
                const amountPaise = index === percentages.length - 1
                    ? remainingPaise
                    : Math.round(billTotalPaise * percentage / 100);
                remainingPaise -= amountPaise;
                return { label: `Share ${index + 1} (${percentage}%)`, amountPaise };
            });
        }
        if (splitMode === "person") {
            const baseShare = Math.floor(billTotalPaise / splitPeopleCount);
            return Array.from({ length: splitPeopleCount }, (_, index) => ({
                label: `Person ${index + 1}`,
                amountPaise: baseShare + (index < billTotalPaise % splitPeopleCount ? 1 : 0),
            }));
        }
        if (splitMode === "item") {
            const shares = Array.from({ length: splitPeopleCount }, (_, index) => ({
                label: `Person ${index + 1}`,
                amountPaise: 0,
                items: [],
            }));
            let itemTotalPaise = 0;
            for (const item of settleOrder?.cart || []) {
                const personIndex = Math.max(0, Math.min(
                    splitPeopleCount - 1,
                    Number(itemAssignments[item.id]) || 0,
                ));
                const amountPaise = Math.round(Number(item.price || 0) * Number(item.quantity || 0) * 100);
                shares[personIndex].amountPaise += amountPaise;
                shares[personIndex].items.push({
                    id: item.id,
                    name: item.name,
                    quantity: item.quantity,
                    amountPaise,
                });
                itemTotalPaise += amountPaise;
            }
            if (shares.length) shares[0].amountPaise += billTotalPaise - itemTotalPaise;
            return shares;
        }
        return [{ label: "Full bill", amountPaise: billTotalPaise }];
    })();
    const canSaveSplit = splitMode !== "percentage" || percentagesValid;

    return (
        <main className="min-h-screen overflow-y-auto bg-[#1f1f1f] px-3 py-6 text-[#f5f5f5] sm:px-6">
            <div className="mx-auto max-w-7xl">
                <div className="mb-6 flex items-center gap-4 sm:mb-8">
                    <Link to={backPath} className="rounded-full p-3 text-[#d3d3d3] transition-colors hover:bg-[#d3d3d3] hover:text-[#1a1a1a]" aria-label="Back to previous page">
                        <FaArrowLeft />
                    </Link>
                    <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#ababab] sm:text-xs">Point of sale</p>
                        <h1 className="text-2xl font-semibold sm:text-3xl">Tables</h1>
                    </div>
                </div>

                <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8">
                    {visibleTables.map((table) => {
                        const occupiedOrder = orderForTable(table);
                        const isOccupied = Boolean(occupiedOrder);
                        const isSaved = occupiedOrder?.status === "saved";
                        const isBillSaved = Boolean(occupiedOrder?.billSavedAt);
                        const unprintedItems = occupiedOrder ? getUnprintedKotItems(occupiedOrder) : [];
                        const timerEnd = isBillSaved ? new Date(occupiedOrder.billSavedAt).getTime() : now;
                        return (
                            <div key={table} className="relative">
                                <button type="button" onClick={() => openTableOrder(table)} className={`group flex min-h-[112px] w-full flex-col items-center justify-center rounded-[14px] px-2 py-3 text-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#d3d3d3] hover:text-[#1a1a1a] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-[#d3d3d3] ${isSaved ? "bg-[#38a169] text-white" : isOccupied ? "bg-[#f6c453] text-[#1a1a1a]" : "bg-[#2a2a2a]"}`}>
                                    {occupiedOrder && (
                                        <span className={`mb-1 text-[10px] font-semibold tabular-nums ${isSaved ? "text-white/80" : "text-[#5a4300]"}`} aria-label="Time since table order was created">
                                            {formatElapsed(occupiedOrder.createdAt, timerEnd)}
                                        </span>
                                    )}
                                    <span className="text-lg font-semibold sm:text-xl lg:text-2xl">{table}</span>
                                    <span className={`mt-1 text-[10px] sm:text-xs ${isSaved ? "text-white/80" : isOccupied ? "text-[#5a4300]" : "text-[#ababab] group-hover:text-[#555555]"}`}>{isBillSaved ? "Bill printed" : isSaved ? "Ready to settle" : isOccupied ? "Occupied" : "Available"}</span>
                                </button>
                                {occupiedOrder && <div className="absolute bottom-0 left-1/2 z-10 flex -translate-x-1/2 translate-y-1/2 overflow-hidden rounded-[10px] border border-black/20 bg-[#1f1f1f] shadow-lg">
                                    {!isSaved && <>
                                        <button type="button" onClick={() => openOrderView(occupiedOrder)} className="flex size-8 items-center justify-center text-[#f5f5f5] hover:bg-[#d3d3d3] hover:text-[#1a1a1a] sm:size-9" aria-label={`View order for table ${table}`} title="View order and KOT print times"><FaEye /></button>
                                        <button type="button" onClick={() => void printNewKotItems(occupiedOrder)} disabled={!unprintedItems.length || printingOrderId === occupiedOrder.id} className="flex size-8 items-center justify-center text-[#f5f5f5] hover:bg-[#d3d3d3] hover:text-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-40 sm:size-9" aria-label={`Print new KOT items for table ${table}`} title={printingOrderId === occupiedOrder.id ? "Printing KOT" : "Print new KOT items"}><FaPrint /></button>
                                        <button type="button" onClick={() => { setTransferOrder(occupiedOrder); setTargetTable(""); setTransferMessage(""); }} className="px-2 text-[10px] font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a] sm:text-xs" aria-label={`Move order from table ${table}`} title="Move table order">Move</button>
                                    </>}
                                    {isBillSaved ? (
                                        <button type="button" onClick={() => void releaseTable(occupiedOrder)} disabled={isSettling} className="flex size-8 items-center justify-center text-[#f5f5f5] hover:bg-[#d3d3d3] hover:text-[#1a1a1a] disabled:opacity-50 sm:size-9" aria-label={`Release table ${table}`} title="Save and release table">
                                            <FaFloppyDisk />
                                        </button>
                                    ) : (
                                        <button type="button" onClick={() => openSettlement(occupiedOrder)} className={`${isSaved ? "" : "rounded-r-[10px]"} bg-[#d3d3d3] px-2 text-[10px] font-semibold text-[#1a1a1a] hover:bg-white sm:px-3 sm:text-xs`}>
                                            Settle Bill
                                        </button>
                                    )}
                                </div>}
                            </div>
                        );
                    })}
                </section>
                {kotMessage && <p role="status" className="mt-4 rounded-[10px] bg-[#2a2a2a] px-3 py-2 text-sm text-[#f7d78c]">{kotMessage}</p>}
            </div>
            {settleOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <section role="dialog" aria-modal="true" aria-labelledby="settlement-title" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[20px] bg-[#2a2a2a] p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm uppercase tracking-[0.16em] text-[#ababab]">Settle table {settleOrder.orderDetails?.tableNumber}</p>
                                <h2 id="settlement-title" className="text-2xl font-semibold">Bill {settleOrder.orderNumber}</h2>
                            </div>
                            <button type="button" onClick={() => { setSettleOrder(null); setPaidAmount(""); setSettlementMessage(""); }} disabled={isSettling} className="rounded-full p-2 text-xl text-[#ababab] hover:bg-[#3a3a3a] disabled:opacity-50" aria-label="Close settlement">&times;</button>
                        </div>
                        <p className="mt-5 flex justify-between text-lg">
                            <span>Total</span>
                            <strong>{formatMoneyPaise(billTotalPaise)}</strong>
                        </p>

                        <label className="mt-5 grid gap-2 text-sm text-[#ababab]">
                            Split bill
                            <select value={splitMode} onChange={(event) => setSplitMode(event.target.value)} className="field">
                                <option value="none">No split</option>
                                <option value="percentage">By percentage</option>
                                <option value="person">By person (equal)</option>
                                <option value="item">By items</option>
                            </select>
                        </label>

                        {splitMode === "percentage" && (
                            <div className="mt-3 rounded-[12px] bg-[#1f1f1f] p-3">
                                <div className="space-y-2">
                                    {splitPercentages.map((percentage, index) => (
                                        <label key={index} className="flex items-center gap-3 text-sm text-[#ababab]">
                                            Share {index + 1}
                                            <span className="ml-auto flex items-center gap-1">
                                                <input
                                                    type="number"
                                                    min="0.01"
                                                    max="100"
                                                    step="0.01"
                                                    value={percentage}
                                                    onChange={(event) => setSplitPercentages((current) => current.map((value, itemIndex) => itemIndex === index ? event.target.value : value))}
                                                    className="w-24 rounded-[8px] border border-[#444] bg-[#2a2a2a] px-2 py-1 text-right text-[#f5f5f5]"
                                                    aria-label={`Percentage for share ${index + 1}`}
                                                />
                                                <span>%</span>
                                                {splitPercentages.length > 2 && (
                                                    <button type="button" onClick={() => setSplitPercentages((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="ml-1 rounded px-2 py-1 text-[#f08080] hover:bg-[#3a3a3a]" aria-label={`Remove share ${index + 1}`}>×</button>
                                                )}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                                <button type="button" onClick={() => setSplitPercentages((current) => [...current, ""])} disabled={splitPercentages.length >= 8} className="mt-3 text-xs font-semibold text-[#d3d3d3] hover:text-white disabled:opacity-40">
                                    Add share
                                </button>
                                <p className={`mt-2 text-xs ${percentagesValid ? "text-[#38a169]" : "text-[#f08080]"}`} role="status">
                                    Total: {percentages.reduce((sum, percentage) => sum + (Number.isFinite(percentage) ? percentage : 0), 0).toFixed(2)}% (must equal 100%)
                                </p>
                            </div>
                        )}

                        {(splitMode === "person" || splitMode === "item") && (
                            <label className="mt-3 grid gap-2 text-sm text-[#ababab]">
                                Number of people
                                <input
                                    type="number"
                                    min="2"
                                    max="12"
                                    step="1"
                                    value={splitCount}
                                    onChange={(event) => {
                                        const count = Number.parseInt(event.target.value, 10);
                                        setSplitCount(Number.isNaN(count) ? 2 : Math.max(2, Math.min(12, count)));
                                    }}
                                    className="field"
                                />
                            </label>
                        )}

                        {splitMode === "item" && (
                            <div className="mt-3 space-y-2 rounded-[12px] bg-[#1f1f1f] p-3">
                                {(settleOrder.cart || []).map((item) => (
                                    <label key={item.id} className="flex items-center justify-between gap-3 text-sm text-[#ababab]">
                                        <span className="min-w-0 truncate">{item.quantity} × {item.name}</span>
                                        <select
                                            value={Math.max(0, Math.min(splitPeopleCount - 1, Number(itemAssignments[item.id]) || 0))}
                                            onChange={(event) => setItemAssignments((current) => ({ ...current, [item.id]: Number(event.target.value) }))}
                                            className="max-w-32 rounded-[8px] border border-[#444] bg-[#2a2a2a] px-2 py-1 text-[#f5f5f5]"
                                            aria-label={`Assign ${item.name} to a person`}
                                        >
                                            {Array.from({ length: splitPeopleCount }, (_, index) => (
                                                <option key={index} value={index}>Person {index + 1}</option>
                                            ))}
                                        </select>
                                    </label>
                                ))}
                            </div>
                        )}

                        <div className="mt-3 space-y-2 rounded-[12px] border border-[#444] p-3">
                            <h3 className="text-sm font-semibold text-[#d3d3d3]">Split amounts</h3>
                            {splitShares.map((share) => (
                                <div key={share.label} className="flex justify-between gap-3 text-sm text-[#ababab]">
                                    <span>{share.label}</span>
                                    <strong className="text-[#f5f5f5]">{formatMoneyPaise(share.amountPaise)}</strong>
                                </div>
                            ))}
                        </div>

                        <label className="mt-4 grid gap-2 text-sm text-[#ababab]">
                            Customer paid
                            <input autoFocus type="text" inputMode="numeric" value={paidAmount} onChange={(event) => setPaidAmount(event.target.value.replace(/\D/g, ""))} className="field" />
                        </label>
                        <p className="mt-3 flex justify-between rounded-[10px] bg-[#1f1f1f] px-3 py-3">
                            <span>Return to customer</span>
                            <strong>{formatMoneyPaise(Math.round(changeDue * 100))}</strong>
                        </p>
                        <p className="mt-3 text-xs text-[#ababab]">Complete closes the order without printing. Save &amp; Print freezes the timer; use the floppy-disk button when the guests leave.</p>
                        {settlementMessage && <p className="mt-3 text-sm text-[#ffb8a8]" role="alert">{settlementMessage}</p>}
                        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <button type="button" onClick={() => { setSettleOrder(null); setPaidAmount(""); setSettlementMessage(""); }} disabled={isSettling} className="rounded-[10px] border border-[#555] px-3 py-3 text-sm font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a] disabled:opacity-50">Cancel</button>
                            <button type="button" onClick={() => void releaseTable(settleOrder)} disabled={isSettling} className="rounded-[10px] bg-[#38a169] px-3 py-3 text-sm font-semibold text-white hover:bg-[#2f855a] disabled:opacity-50">{isSettling ? "Completing..." : "Complete"}</button>
                            <button type="button" onClick={() => void saveAndPrintBill()} disabled={isSettling || !canSaveSplit} className="rounded-[10px] bg-[#d3d3d3] px-3 py-3 text-sm font-semibold text-[#1a1a1a] disabled:opacity-50">{isSettling ? "Printing..." : "Save & Print"}</button>
                        </div>
                    </section>
                </div>
            )}
            {transferOrder && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="transfer-title" className="w-full max-w-md rounded-[20px] bg-[#2a2a2a] p-5"><div className="flex items-center justify-between"><div><p className="text-sm uppercase tracking-[0.16em] text-[#ababab]">Table {transferOrder.orderDetails?.tableNumber}</p><h2 id="transfer-title" className="text-2xl font-semibold">Move KOT</h2></div><button type="button" onClick={() => setTransferOrder(null)} className="rounded-full p-2 text-xl text-[#ababab] hover:bg-[#3a3a3a]" aria-label="Close table transfer">&times;</button></div><label className="mt-5 grid gap-2 text-sm text-[#ababab]">Move to table<select value={targetTable} onChange={(event) => setTargetTable(event.target.value)} className="field"><option value="">Select an available table</option>{availableTransferTables.map((table) => <option key={table} value={table}>{table}</option>)}</select></label><p className="mt-3 text-sm text-[#ababab]">A short transfer slip will print before the existing order moves.</p>{transferMessage && <p className="mt-3 text-sm text-[#f7d78c]" role="alert">{transferMessage}</p>}<div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={() => setTransferOrder(null)} className="rounded-[10px] border border-[#555] px-3 py-3 text-sm font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a]">Cancel</button><button type="button" onClick={moveTableOrder} disabled={!targetTable || isTransferring} className="rounded-[10px] bg-[#d3d3d3] px-3 py-3 text-sm font-semibold text-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-40">{isTransferring ? "Printing..." : "Print & Move"}</button></div></section></div>}
        </main>
    );
};

export default Tables