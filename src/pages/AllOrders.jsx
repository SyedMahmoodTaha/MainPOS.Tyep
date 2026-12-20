import { useEffect, useState } from "react";
import { FaArrowLeft, FaEye, FaPrint, FaXmark } from "react-icons/fa6";
import { Link, useLocation } from "react-router-dom";
import { printOrder, readOrders } from "../utils/orderStorage";
import { getCurrentUser } from "../utils/auth";
import { getCartLineTotal } from "../utils/billMath";

const formatCurrency = (amount) => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
}).format(Math.round(Number(amount) || 0));

const formatDateTime = (order) => {
    const date = new Date(order.hostCreatedAt || order.createdAt);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
};

const getOrderLocation = (order) => order.orderType === "Table"
    ? `Table ${order.orderDetails?.tableNumber || "Unassigned"}`
    : order.orderType || "Walk-in";

const AllOrders = () => {
    const location = useLocation();
    const user = getCurrentUser();
    const canViewFinancialDetails = user?.role === "Admin";
    const backPath = location.state?.from === "/more-settings"
        ? "/more-settings"
        : canViewFinancialDetails ? "/admin-settings" : "/";
    const [orders, setOrders] = useState(readOrders);
    const [search, setSearch] = useState("");
    const [viewOrder, setViewOrder] = useState(null);
    const [reprintOrder, setReprintOrder] = useState(null);
    const completedOrders = orders.filter((order) => order.status === "completed");
    const searchTerm = search.trim().toLowerCase();
    const visibleOrders = completedOrders.filter((order) => [
        order.orderNumber,
        order.orderType,
        order.orderDetails?.customerName,
        order.orderDetails?.phone,
        order.orderDetails?.tableNumber,
    ].some((value) => String(value || "").toLowerCase().includes(searchTerm)));

    useEffect(() => {
        const refreshOrders = () => setOrders(readOrders());
        window.addEventListener("tyep-orders-updated", refreshOrders);
        window.addEventListener("storage", refreshOrders);
        return () => {
            window.removeEventListener("tyep-orders-updated", refreshOrders);
            window.removeEventListener("storage", refreshOrders);
        };
    }, []);

    return (
        <main className="min-h-screen bg-surface-0 px-4 py-6 text-text-1 sm:px-6">
            <div className="mx-auto max-w-5xl">
                <div className="mb-6 flex items-center gap-4 sm:mb-8">
                    <Link to={backPath} className="rounded-full p-3 text-text-2 transition-colors hover:bg-accent hover:text-ink" aria-label={backPath === "/more-settings" ? "Back to More Settings" : canViewFinancialDetails ? "Back to settings" : "Back to home"}>
                        <FaArrowLeft />
                    </Link>
                    <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-text-3">Order history</p>
                        <h1 className="text-3xl font-semibold">All Orders</h1>
                    </div>
                </div>

                <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-text-3">{completedOrders.length} completed {completedOrders.length === 1 ? "order" : "orders"}</p>
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search order, customer, phone, or table"
                        aria-label="Search completed orders"
                        className="w-full rounded-[10px] border border-border bg-surface-1 px-3 py-3 text-sm text-text-1 outline-none placeholder:text-subtle focus:border-border-accent sm:max-w-sm"
                    />
                </div>

                {visibleOrders.length === 0 ? (
                    <section className="rounded-[16px] bg-surface-1 p-8 text-center text-text-3">
                        {completedOrders.length === 0 ? "Completed orders will appear here." : "No completed orders match this search."}
                    </section>
                ) : (
                    <div className="divide-y divide-border-soft border-y border-border-soft">
                        {visibleOrders.map((order) => (
                            <article key={order.id} className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="font-semibold">#{order.orderNumber || order.id}</h2>
                                        <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-semibold uppercase text-success-foreground">Completed</span>
                                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${order.paymentStatus === "paid" ? "bg-success-soft text-success-foreground" : "bg-danger text-solid-foreground"}`}>{order.paymentStatus === "paid" ? "Paid" : "Due"}</span>
                                    </div>
                                    <p className="mt-1 text-sm text-text-3">{getOrderLocation(order)} · {formatDateTime(order)}</p>
                                    {canViewFinancialDetails && <p className="mt-1 text-sm font-semibold">{formatCurrency(order.total)}</p>}
                                </div>
                                <div className="flex shrink-0 gap-2">
                                    <button type="button" onClick={() => setViewOrder(order)} className="inline-flex items-center gap-2 rounded-[10px] border border-border-strong px-3 py-2 text-sm font-medium text-text-1 transition-colors hover:bg-surface-2" aria-label={`View order ${order.orderNumber || order.id}`}>
                                        <FaEye /> <span>View</span>
                                    </button>
                                    {canViewFinancialDetails && <button type="button" onClick={() => setReprintOrder(order)} className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent-hover" aria-label={`Reprint order ${order.orderNumber || order.id}`}>
                                        <FaPrint /> <span>Reprint</span>
                                    </button>}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </div>

            {viewOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewOrder(null); }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="all-order-view-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[16px] bg-surface-1 p-5 text-text-1 shadow-2xl">
                        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                            <div>
                                <p className="text-sm uppercase tracking-[0.16em] text-text-3">{getOrderLocation(viewOrder)}</p>
                                <h2 id="all-order-view-title" className="mt-1 text-2xl font-semibold">Order #{viewOrder.orderNumber || viewOrder.id}</h2>
                                <p className="mt-1 text-sm text-text-3">{formatDateTime(viewOrder)}</p>
                            </div>
                            <button type="button" onClick={() => setViewOrder(null)} className="rounded-full p-2 text-text-3 transition-colors hover:bg-surface-2 hover:text-solid-foreground" aria-label="Close order details">
                                <FaXmark />
                            </button>
                        </div>

                        <div className="space-y-2 border-b border-border py-4 text-sm">
                            {viewOrder.orderDetails?.customerName && <p className="flex justify-between gap-4"><span className="text-text-3">Customer</span><span className="text-right">{viewOrder.orderDetails.customerName}</span></p>}
                            {viewOrder.orderDetails?.phone && <p className="flex justify-between gap-4"><span className="text-text-3">Phone</span><span className="text-right">{viewOrder.orderDetails.phone}</span></p>}
                            {viewOrder.orderDetails?.address && <p className="flex justify-between gap-4"><span className="text-text-3">Address</span><span className="text-right">{viewOrder.orderDetails.address}</span></p>}
                            {viewOrder.cashier && <p className="flex justify-between gap-4"><span className="text-text-3">Cashier</span><span className="text-right">{viewOrder.cashier}</span></p>}
                        </div>
                        <p className="flex justify-between border-b border-border py-3 text-sm"><span className="text-text-3">Payment status</span><strong>{viewOrder.paymentStatus === "paid" ? "Paid" : "Due"}</strong></p>

                        <div className="space-y-3 py-4">
                            {(viewOrder.cart || []).map((item, index) => (
                                <div key={`${item.id || item.name}-${index}`} className="flex justify-between gap-4 text-sm">
                                    <span>{item.quantity || 1} × {item.name}{item.note ? <span className="block text-xs text-text-3">{item.note}</span> : null}</span>
                                    {canViewFinancialDetails && <span className="shrink-0">{formatCurrency(getCartLineTotal(item))}</span>}
                                </div>
                            ))}
                        </div>

                        {viewOrder.orderNote && <p className="border-t border-border py-3 text-sm"><span className="text-text-3">Order note: </span>{viewOrder.orderNote}</p>}
                        {canViewFinancialDetails && <div className="space-y-2 border-t border-border pt-4 text-sm">
                            {viewOrder.subtotal !== undefined && <p className="flex justify-between"><span className="text-text-3">Subtotal</span><span>{formatCurrency(viewOrder.subtotal)}</span></p>}
                            {Number(viewOrder.charges?.Delivery || viewOrder.deliveryCharge || 0) > 0 && <p className="flex justify-between"><span className="text-text-3">Delivery</span><span>{formatCurrency(viewOrder.charges?.Delivery || viewOrder.deliveryCharge)}</span></p>}
                            {Number(viewOrder.charges?.Parcel || viewOrder.parcelCharge || 0) > 0 && <p className="flex justify-between"><span className="text-text-3">Parcel</span><span>{formatCurrency(viewOrder.charges?.Parcel || viewOrder.parcelCharge)}</span></p>}
                            {Number(viewOrder.discount || 0) > 0 && <p className="flex justify-between"><span className="text-text-3">Discount</span><span>-{formatCurrency(viewOrder.discount)}</span></p>}
                            <p className="flex justify-between text-lg font-semibold"><span>Total</span><span>{formatCurrency(viewOrder.total)}</span></p>
                        </div>}

                        {canViewFinancialDetails && <button type="button" onClick={() => setReprintOrder(viewOrder)} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-3 font-semibold text-ink transition-colors hover:bg-accent-hover">
                            <FaPrint /> Reprint receipt
                        </button>}
                    </section>
                </div>
            )}

            {reprintOrder && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setReprintOrder(null); }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="all-order-reprint-title" className="w-full max-w-sm rounded-[16px] bg-surface-1 p-5 text-text-1 shadow-2xl">
                        <h2 id="all-order-reprint-title" className="text-xl font-semibold">Choose what to reprint</h2>
                        <p className="mt-1 text-sm text-text-3">Order #{reprintOrder.orderNumber || reprintOrder.id}</p>
                        <div className="mt-5 grid gap-3">
                            <button type="button" onClick={() => { void printOrder(reprintOrder, "cashier", { includeKitchenCopy: false }); setReprintOrder(null); }} className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-3 font-semibold text-ink transition-colors hover:bg-accent-hover">
                                <FaPrint /> Cashier bill
                            </button>
                            <button type="button" onClick={() => { void printOrder(reprintOrder, "kitchen", { includeKitchenCopy: false }); setReprintOrder(null); }} className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-border-strong px-4 py-3 font-semibold text-text-1 transition-colors hover:bg-surface-2">
                                <FaPrint /> KOT
                            </button>
                            <button type="button" onClick={() => setReprintOrder(null)} className="rounded-[10px] px-4 py-2 text-sm text-text-3 transition-colors hover:bg-surface-2 hover:text-text-1">
                                Cancel
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
};

export default AllOrders;