import { useEffect, useState, useSyncExternalStore } from "react";
import { FaArrowLeft, FaRightFromBracket, FaTruckFast } from "react-icons/fa6";
import { Link, useLocation } from "react-router-dom";
import {
    createDeliveryRider,
    isDeliveryCloudConfigured,
    listenDeliveryManager,
    signInDeliveryManager,
    signOutDeliveryManager,
    setDeliveryRiderEnabled,
    subscribeDeliveryOrders,
    subscribeDeliveryRiders,
    syncDeliveryOrders,
} from "../utils/deliveryCloud";
import { isDeliveryEnabled, setDeliveryEnabled, subscribeDeliveryEnabled } from "../utils/deliverySettings";
import { readOrders } from "../utils/orderStorage";
import { requestConfirmation } from "../utils/interactions";

const formatCurrency = (amount) => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
}).format(Math.round(Number(amount) || 0));

const orderStatuses = {
    available: { label: "Available", className: "bg-warning-soft text-warning-text" },
    with_rider: { label: "Picked up", className: "bg-info-soft text-info-text" },
    on_way: { label: "On the way", className: "bg-info-soft text-info-text" },
    delivered: { label: "Delivered", className: "bg-success-soft text-success-text" },
};

const Delivery = () => {
    const location = useLocation();
    const [manager, setManager] = useState(null);
    const [managerAuthChecked, setManagerAuthChecked] = useState(!isDeliveryCloudConfigured);
    const deliveryEnabled = useSyncExternalStore(subscribeDeliveryEnabled, isDeliveryEnabled, isDeliveryEnabled);
    const [riders, setRiders] = useState([]);
    const [orders, setOrders] = useState([]);
    const [previewOrder, setPreviewOrder] = useState(null);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);
    const [riderDraft, setRiderDraft] = useState({
        name: "",
        email: "",
        password: "",
        phone: "",
        area: "",
    });
    const [savingRider, setSavingRider] = useState(false);
    const [riderActionUid, setRiderActionUid] = useState("");
    const [now, setNow] = useState(Date.now);

    useEffect(() => {
        const unsubscribe = listenDeliveryManager((profile, error) => {
            setManager(profile);
            setManagerAuthChecked(true);
            if (error) setMessage(`Could not check the Firebase account: ${error.message}`);
        });
        return unsubscribe;
    }, []);

    useEffect(() => {
        const handleSyncError = (event) => {
            setMessage(`Could not sync delivery orders: ${event.detail?.message || "Unknown sync error"}`);
        };
        window.addEventListener("tyep-delivery-sync-error", handleSyncError);
        return () => window.removeEventListener("tyep-delivery-sync-error", handleSyncError);
    }, []);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!previewOrder) return undefined;
        const closeOnEscape = (event) => {
            if (event.key === "Escape") setPreviewOrder(null);
        };
        window.addEventListener("keydown", closeOnEscape);
        return () => window.removeEventListener("keydown", closeOnEscape);
    }, [previewOrder]);

    useEffect(() => {
        if (!manager) return undefined;
        const handleError = (error) => setMessage(`Could not load delivery data: ${error.message}`);
        const stopOrders = subscribeDeliveryOrders(setOrders, handleError);
        const stopRiders = subscribeDeliveryRiders(setRiders, handleError);
        void syncDeliveryOrders(readOrders()).catch((error) => {
            setMessage(`Could not publish POS delivery orders: ${error.message}`);
        });
        return () => {
            stopOrders();
            stopRiders();
        };
    }, [manager]);

    const submitLogin = async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        setSuccess("");
        try {
            const profile = await signInDeliveryManager(email, password);
            setManager(profile);
            setManagerAuthChecked(true);
            setPassword("");
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    };

    const submitRider = async (event) => {
        event.preventDefault();
        setSavingRider(true);
        setMessage("");
        setSuccess("");
        try {
            await createDeliveryRider(riderDraft);
            setRiderDraft({ name: "", email: "", password: "", phone: "", area: "" });
            setSuccess("Rider account created. Share the email and initial password privately with the rider.");
        } catch (error) {
            setMessage(`Could not add rider: ${error.message}`);
        } finally {
            setSavingRider(false);
        }
    };

    const toggleRiderAccess = async (rider) => {
        const enabled = rider.enabled === false;
        const activeOrders = orders.filter((order) => order.riderUid === rider.uid
            && ["with_rider", "on_way"].includes(order.status));
        if (!enabled && ((Number(rider.activeCount) || 0) > 0 || activeOrders.length > 0)) {
            setMessage("This rider still has active deliveries. Complete them before removing access.");
            return;
        }
        const action = enabled ? "restore access to" : "remove access for";
        const confirmed = await requestConfirmation({
            title: enabled ? "Restore rider access?" : "Remove rider access?",
            message: `Are you sure you want to ${action} ${rider.name || rider.email}? This keeps their Firebase account and delivery history; you can change this later.`,
            confirmLabel: enabled ? "Restore access" : "Remove access",
            tone: enabled ? "neutral" : "danger",
        });
        if (!confirmed) return;

        setRiderActionUid(rider.uid);
        setMessage("");
        setSuccess("");
        try {
            await setDeliveryRiderEnabled(rider.uid, enabled);
            setSuccess(enabled
                ? `${rider.name || rider.email} can sign in to the rider app again.`
                : `${rider.name || rider.email} can no longer access the rider app.`);
        } catch (error) {
            setMessage(`Could not update rider access: ${error.message}`);
        } finally {
            setRiderActionUid("");
        }
    };

    const isRiderOnline = (rider) => {
        const lastSeenAt = rider.lastSeenAt;
        if (!lastSeenAt) return false;
        const timestamp = typeof lastSeenAt.toDate === "function" ? lastSeenAt.toDate().getTime() : new Date(lastSeenAt).getTime();
        return rider.enabled !== false && Number.isFinite(timestamp) && now - timestamp <= 90000;
    };

    const ongoingOrders = orders.filter((order) => order.status !== "delivered");
    const deliveredOrders = orders.filter((order) => order.status === "delivered");
    const selectedOrder = previewOrder?.locationKey === location.key
        ? orders.find((order) => order.id === previewOrder.order.id) || previewOrder.order
        : null;
    const renderOrderCards = (sectionOrders) => sectionOrders.map((order) => {
        const status = orderStatuses[order.status] || {
            label: String(order.status || "Unknown").replaceAll("_", " "),
            className: "bg-surface-2 text-text-2",
        };
        const riderLabel = order.riderName || (order.status === "available" ? "Waiting for rider" : "Rider not listed");
        return (
            <button
                type="button"
                key={order.id}
                onClick={() => setPreviewOrder({ order, locationKey: location.key })}
                aria-label={`Preview delivery order ${order.orderNumber || order.posOrderId}`}
                className="group min-h-11 w-full rounded-[16px] border border-border-soft bg-surface-1 p-4 text-left transition-[transform,background-color,border-color] duration-100 hover:border-border-strong hover:bg-surface-2 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
                <span className="flex items-start justify-between gap-3">
                    <span>
                        <span className="block text-lg font-semibold">#{order.orderNumber || order.posOrderId}</span>
                        <span className="mt-1 block text-sm text-text-3">{order.customerName || "Customer"}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}>{status.label}</span>
                </span>
                <span className="mt-3 block truncate text-sm text-text-2">{order.address || "No delivery address"}</span>
                <span className="mt-4 flex items-end justify-between gap-3 border-t border-border pt-3">
                    <span>
                        <span className="block text-xs text-subtle">Rider</span>
                        <span className="mt-1 block max-w-[190px] truncate text-sm">{riderLabel}</span>
                    </span>
                    <span className="text-right">
                        <span className="block text-xs text-subtle">Order total</span>
                        <span className="mt-1 block text-base font-semibold">{formatCurrency(order.total)}</span>
                    </span>
                </span>
                <span className="mt-3 block text-xs text-text-3">Open order preview</span>
            </button>
        );
    });

    return (
        <main className="min-h-screen bg-surface-0 px-4 py-6 text-text-1 sm:px-6">
            <div className="mx-auto max-w-6xl">
                <header className="mb-7 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Link to="/" className="rounded-full p-3 text-text-2 hover:bg-accent hover:text-ink" aria-label="Back to home"><FaArrowLeft /></Link>
                        <div>
                            <p className="text-sm uppercase tracking-[0.2em] text-text-3">Delivery operations</p>
                            <h1 className="text-3xl font-semibold">Delivery</h1>
                        </div>
                    </div>
                    {manager && <button type="button" onClick={() => void signOutDeliveryManager()} className="inline-flex items-center gap-2 rounded-[10px] border border-border-strong px-3 py-2 text-sm hover:bg-surface-2"><FaRightFromBracket /> Sign out</button>}
                </header>

                {!isDeliveryCloudConfigured && (
                    <section className="mb-5 rounded-[16px] border border-border-warning bg-warning-soft p-5 text-sm text-warning-text">
                        Add your Firebase web app settings to the POS `.env` file and restart the app. Follow the setup steps in `DAPP/README.md`.
                    </section>
                )}
                {message && <p role="alert" className="mb-5 rounded-[12px] border border-border-danger bg-danger-soft px-4 py-3 text-sm text-warning-text">{message}</p>}
                {success && <p role="status" className="mb-5 rounded-[12px] border border-border-success bg-success-soft px-4 py-3 text-sm text-success-text">{success}</p>}

                <section className="mb-5 rounded-[16px] border border-border-soft bg-surface-1 p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h2 className="font-semibold">Delivery app sync</h2>
                            <p className="mt-1 text-sm text-text-3">
                                {deliveryEnabled
                                    ? "New POS Delivery orders are sent to the rider app."
                                    : "POS users can still take and save Delivery orders, but they will not be sent to the rider app. Existing app records are unchanged."}
                            </p>
                        </div>
                        <button
                            type="button"
                            aria-pressed={deliveryEnabled}
                            onClick={() => {
                                const nextEnabled = !deliveryEnabled;
                                setDeliveryEnabled(nextEnabled);
                                setSuccess(nextEnabled
                                    ? "Delivery app sync is enabled. Pending POS Delivery orders will be sent to the rider app."
                                    : "Delivery app sync is disabled. POS Delivery orders will not be sent to the rider app.");
                                setMessage("");
                            }}
                            className={`rounded-[10px] px-4 py-2.5 text-sm font-semibold transition-colors ${deliveryEnabled
                                ? "border border-border-danger text-warning-text hover:bg-danger-soft"
                                : "bg-accent text-ink hover:bg-accent-hover"}`}
                        >
                            {deliveryEnabled ? "Disable delivery sync" : "Enable delivery sync"}
                        </button>
                    </div>
                </section>

                {!manager && !managerAuthChecked ? (
                    <section role="status" className="mx-auto max-w-md rounded-[20px] bg-surface-1 p-6 text-sm text-text-3">
                        Checking saved delivery connection...
                    </section>
                ) : !manager ? (
                    <section className="mx-auto max-w-md rounded-[20px] bg-surface-1 p-6">
                        <h2 className="text-xl font-semibold">Connect delivery service</h2>
                        <p className="mt-2 text-sm text-text-3">Sign in with the Firebase delivery-manager account configured for this POS.</p>
                        <form onSubmit={submitLogin} className="mt-5 grid gap-4">
                            <label className="grid gap-2 text-sm text-text-3">Firebase email<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="field" /></label>
                            <label className="grid gap-2 text-sm text-text-3">Password<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="field" /></label>
                            <button disabled={!isDeliveryCloudConfigured || busy} className="rounded-[12px] bg-accent px-4 py-3 font-semibold text-ink disabled:opacity-50">{busy ? "Connecting..." : "Connect POS"}</button>
                        </form>
                    </section>
                ) : (
                    <>
                        <div className="mb-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {[
                                ["Ongoing orders", ongoingOrders.length],
                                ["Delivered", deliveredOrders.length],
                                ["Rider accounts", riders.filter((rider) => rider.enabled !== false).length],
                                ["Online now", riders.filter(isRiderOnline).length],
                            ].map(([label, count]) => <section key={label} className="rounded-[16px] border border-border-soft bg-surface-1 p-4"><p className="text-sm text-text-3">{label}</p><p className="mt-1 text-2xl font-semibold">{count}</p></section>)}
                        </div>

                        <section className="mb-8">
                            <div className="mb-4 flex items-end justify-between gap-3">
                                <div>
                                    <h2 className="text-xl font-semibold">Ongoing</h2>
                                    <p className="mt-1 text-sm text-text-3">Available for pickup, picked up, and on the way</p>
                                </div>
                                <span className="rounded-full bg-surface-1 px-3 py-1 text-sm text-text-3">{ongoingOrders.length}</span>
                            </div>
                            {ongoingOrders.length === 0
                                ? <p className="rounded-[16px] border border-dashed border-border bg-surface-1 p-6 text-sm text-text-3">No ongoing delivery orders.</p>
                                : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{renderOrderCards(ongoingOrders)}</div>}
                        </section>

                        <section className="mb-8">
                            <div className="mb-4 flex items-end justify-between gap-3">
                                <div>
                                    <h2 className="text-xl font-semibold">Delivered</h2>
                                    <p className="mt-1 text-sm text-text-3">Completed delivery orders</p>
                                </div>
                                <span className="rounded-full bg-surface-1 px-3 py-1 text-sm text-text-3">{deliveredOrders.length}</span>
                            </div>
                            {deliveredOrders.length === 0
                                ? <p className="rounded-[16px] border border-dashed border-border bg-surface-1 p-6 text-sm text-text-3">Delivered orders will appear here.</p>
                                : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{renderOrderCards(deliveredOrders)}</div>}
                        </section>

                        <section className="border-t border-border-soft pt-7">
                            <h2 className="mb-1 text-xl font-semibold">Manage riders</h2>
                            <p className="mb-4 text-xs text-subtle"><FaTruckFast className="mr-1 inline" /> Online status expires when the rider app stops checking in. Removing access disables the rider profile but keeps their Firebase login and delivery history.</p>
                            <form onSubmit={submitRider} className="mb-5 rounded-[16px] bg-surface-1 p-5">
                                <h3 className="font-semibold">Add a rider</h3>
                                <p className="mt-1 text-xs text-text-3">This creates the rider's Firebase sign-in and POS delivery profile. Note the initial password before submitting; it is not emailed.</p>
                                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <label className="grid gap-2 text-sm text-text-3">Rider name<input required value={riderDraft.name} onChange={(event) => setRiderDraft((current) => ({ ...current, name: event.target.value }))} className="field" /></label>
                                    <label className="grid gap-2 text-sm text-text-3">Email<input required type="email" autoComplete="email" value={riderDraft.email} onChange={(event) => setRiderDraft((current) => ({ ...current, email: event.target.value }))} className="field" /></label>
                                    <label className="grid gap-2 text-sm text-text-3">Initial password<input required type="password" minLength={6} autoComplete="new-password" value={riderDraft.password} onChange={(event) => setRiderDraft((current) => ({ ...current, password: event.target.value }))} className="field" /></label>
                                    <label className="grid gap-2 text-sm text-text-3">Phone (optional)<input type="tel" value={riderDraft.phone} onChange={(event) => setRiderDraft((current) => ({ ...current, phone: event.target.value }))} className="field" /></label>
                                    <label className="grid gap-2 text-sm text-text-3 sm:col-span-2">Preferred area (optional)<input value={riderDraft.area} onChange={(event) => setRiderDraft((current) => ({ ...current, area: event.target.value }))} className="field" /></label>
                                </div>
                                <button type="submit" disabled={savingRider} className="mt-4 rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-ink disabled:opacity-50">{savingRider ? "Creating rider..." : "Create rider account"}</button>
                            </form>
                            {riders.length === 0 ? <p className="rounded-[16px] bg-surface-1 p-5 text-sm text-text-3">No riders have been added yet. Create the first rider using the form above.</p> : (
                                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                                    {riders.map((rider) => (
                                        <article key={rider.uid} className="rounded-[16px] bg-surface-1 p-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div><h3 className="font-semibold">{rider.name || rider.email || "Rider"}</h3><p className="mt-1 text-sm text-text-3">{rider.email || "No email"}{rider.phone ? ` · ${rider.phone}` : ""}</p></div>
                                                <span className={`rounded-full px-2 py-1 text-xs ${isRiderOnline(rider) ? "bg-success-soft text-success-text" : "bg-surface-2 text-text-3"}`}>{rider.enabled === false ? "Disabled" : isRiderOnline(rider) ? "Online now" : "Offline"}</span>
                                            </div>
                                            <p className="mt-3 text-sm text-text-3">Area: {rider.area || "Not set"} · {Number(rider.activeCount) || 0}/5 active orders</p>
                                            <button
                                                type="button"
                                                disabled={riderActionUid === rider.uid
                                                    || (rider.enabled !== false && ((Number(rider.activeCount) || 0) > 0
                                                        || orders.some((order) => order.riderUid === rider.uid && ["with_rider", "on_way"].includes(order.status))))}
                                                onClick={() => void toggleRiderAccess(rider)}
                                                className="mt-4 rounded-[10px] border border-border-strong px-3 py-2 text-xs font-semibold hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                                            >
                                                {riderActionUid === rider.uid
                                                    ? "Updating..."
                                                    : rider.enabled === false
                                                        ? "Restore access"
                                                        : "Remove access"}
                                            </button>
                                            {rider.enabled !== false && ((Number(rider.activeCount) || 0) > 0
                                                || orders.some((order) => order.riderUid === rider.uid && ["with_rider", "on_way"].includes(order.status))) && (
                                                <p className="mt-2 text-xs text-text-3">Finish active deliveries before removing access.</p>
                                            )}
                                        </article>
                                    ))}
                                </div>
                            )}
                        </section>

                    </>
                )}
            </div>
            {selectedOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOrder(null); }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="delivery-preview-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[18px] border border-border bg-surface-1 p-5 text-text-1 shadow-2xl">
                        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                            <div>
                                <p className="text-sm uppercase tracking-[0.16em] text-text-3">Delivery order</p>
                                <h2 id="delivery-preview-title" className="mt-1 text-2xl font-semibold">#{selectedOrder.orderNumber || selectedOrder.posOrderId}</h2>
                            </div>
                            <button type="button" onClick={() => setPreviewOrder(null)} className="rounded-full px-3 py-1 text-2xl leading-none text-text-3 transition-colors hover:bg-surface-2 hover:text-solid-foreground" aria-label="Close preview">&times;</button>
                        </div>
                        <div className="space-y-2 border-b border-border py-4 text-sm">
                            <p className="flex justify-between gap-4"><span className="text-text-3">Status</span><strong>{orderStatuses[selectedOrder.status]?.label || String(selectedOrder.status || "Unknown").replaceAll("_", " ")}</strong></p>
                            <p className="flex justify-between gap-4"><span className="text-text-3">Customer</span><span className="text-right">{selectedOrder.customerName || "Not provided"}</span></p>
                            {selectedOrder.phone && <p className="flex justify-between gap-4"><span className="text-text-3">Phone</span><a href={`tel:${selectedOrder.phone}`} className="text-right underline">{selectedOrder.phone}</a></p>}
                            <p className="flex justify-between gap-4"><span className="text-text-3">Address</span><span className="max-w-[65%] text-right">{selectedOrder.address || "No address provided"}</span></p>
                            {selectedOrder.riderName && <p className="flex justify-between gap-4"><span className="text-text-3">Rider</span><span className="text-right">{selectedOrder.riderName}</span></p>}
                        </div>
                        <div className="space-y-3 border-b border-border py-4 text-sm">
                            <h3 className="font-semibold">Items</h3>
                            {(selectedOrder.items || []).length === 0
                                ? <p className="text-text-3">No item details available.</p>
                                : (selectedOrder.items || []).map((item, index) => (
                                    <p key={`${item.name}-${index}`} className="flex justify-between gap-4">
                                        <span>{Number(item.quantity) || 0} × {item.name || "Item"}{item.note && <span className="block text-xs text-text-3">{item.note}</span>}</span>
                                    </p>
                                ))}
                            {selectedOrder.orderNote && <p className="border-t border-border pt-3 text-text-3">Note: {selectedOrder.orderNote}</p>}
                        </div>
                        <div className="space-y-2 border-b border-border py-4 text-sm">
                            <p className="flex justify-between"><span className="text-text-3">Order total</span><strong>{formatCurrency(selectedOrder.total)}</strong></p>
                            <p className="flex justify-between"><span className="text-text-3">Prepaid cash</span><span>{formatCurrency((Number(selectedOrder.prepaidCashPaise) || 0) / 100)}</span></p>
                            <p className="flex justify-between"><span className="text-text-3">Prepaid online</span><span>{formatCurrency((Number(selectedOrder.prepaidOnlinePaise) || 0) / 100)}</span></p>
                            {selectedOrder.paymentBreakdown && (
                                <>
                                    <p className="flex justify-between"><span className="text-text-3">Rider collected cash</span><span>{formatCurrency((Number(selectedOrder.paymentBreakdown.collectedCashPaise) || 0) / 100)}</span></p>
                                    <p className="flex justify-between"><span className="text-text-3">Rider collected online</span><span>{formatCurrency((Number(selectedOrder.paymentBreakdown.collectedOnlinePaise) || 0) / 100)}</span></p>
                                </>
                            )}
                        </div>
                        {selectedOrder.lastAmendment && <p className="mt-4 rounded-[10px] bg-warning-soft p-3 text-sm text-warning-text">Order updated after pickup. Revised total: {formatCurrency(selectedOrder.lastAmendment.newTotalPaise / 100)}.</p>}
                        <button type="button" onClick={() => setPreviewOrder(null)} className="mt-5 w-full rounded-[10px] bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-accent-hover">Close preview</button>
                    </section>
                </div>
            )}
        </main>
    );
};

export default Delivery;
