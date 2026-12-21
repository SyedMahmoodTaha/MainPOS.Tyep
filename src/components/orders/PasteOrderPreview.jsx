import {
    getPasteLineTotal,
    getSuggestedPriceChoice,
} from "../../utils/pasteOrder";

const formatPhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.slice(0, 10);
};

const PasteOrderPreview = ({
    order,
    orderNumber,
    orderCount,
    menuOptions,
    formatCurrency,
    onChange,
    onAddToBill,
    onCancel,
}) => {
    if (!order) return null;

    const updateOrder = (changes) => onChange({ ...order, ...changes });
    const updateItem = (itemId, update) => updateOrder({
        items: order.items.map((item) => item.id === itemId ? update(item) : item),
    });
    const total = order.items.reduce((sum, item) => sum + getPasteLineTotal(item), 0);

    const onChooseMenuItem = (item, key) => {
        const match = key === "custom" ? null : menuOptions.find((option) => option.key === key) || null;
        const status = match ? "exact" : "custom";
        const nextItem = { ...item, match, status };
        nextItem.priceChoice = getSuggestedPriceChoice(nextItem, match);
        updateItem(item.id, () => nextItem);
    };

    return (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/70 p-3 backdrop-blur-[2px] sm:p-6">
            <section role="dialog" aria-modal="true" aria-labelledby="paste-order-title" className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface-1 text-text-1 shadow-2xl">
                <header className="flex items-center justify-between gap-4 border-b border-border bg-surface-1 px-5 py-4 sm:px-7">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-lg font-bold text-ink" aria-hidden="true">P</span>
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-text-3">WhatsApp order</p>
                            <h2 id="paste-order-title" className="mt-0.5 text-xl font-bold sm:text-2xl">Review before adding</h2>
                            {orderCount > 1 && <p className="mt-1 text-sm font-semibold text-text-2">Order {orderNumber} of {orderCount}</p>}
                        </div>
                    </div>
                    <button type="button" onClick={onCancel} className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl text-2xl text-text-3 hover:bg-surface-2 hover:text-text-1" aria-label="Cancel pasted order">&times;</button>
                </header>

                <div className="scrollbar-hide min-h-0 flex-1 space-y-6 overflow-y-auto bg-surface-0/50 p-4 sm:p-6">
                    <section className="rounded-2xl border border-border bg-surface-1 p-4 shadow-sm sm:p-5" aria-labelledby="paste-customer-heading">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <div>
                                <h3 id="paste-customer-heading" className="font-bold">Customer and order</h3>
                                <p className="mt-0.5 text-sm text-text-3">Check the delivery details before adding this order.</p>
                            </div>
                            <span className="rounded-full bg-surface-0 px-3 py-1 text-xs font-semibold text-text-2">{order.items.length} {order.items.length === 1 ? "item" : "items"}</span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1 text-sm text-text-3">Order type
                            <select
                                value={order.orderType}
                                onChange={(event) => updateOrder({ orderType: event.target.value })}
                                className="min-h-11 rounded-xl border border-border bg-surface-0 px-3 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                            >
                                <option value="">Choose order type</option>
                                <option value="Delivery">Delivery</option>
                                <option value="Takeaway">Takeaway</option>
                                <option value="Table">Dine-in</option>
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm text-text-3">Customer name
                            <input
                                value={order.orderDetails.customerName || ""}
                                onChange={(event) => updateOrder({ orderDetails: { ...order.orderDetails, customerName: event.target.value } })}
                                className="min-h-11 rounded-xl border border-border bg-surface-0 px-3 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                            />
                        </label>
                        <label className="grid gap-1 text-sm text-text-3">Phone
                            <input
                                type="tel"
                                inputMode="numeric"
                                value={order.orderDetails.phone || ""}
                                onChange={(event) => updateOrder({ orderDetails: { ...order.orderDetails, phone: formatPhone(event.target.value) } })}
                                className="min-h-11 rounded-xl border border-border bg-surface-0 px-3 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                            />
                        </label>
                        <label className="grid gap-1 text-sm text-text-3 sm:col-span-2">Address
                            <textarea
                                rows="2"
                                value={order.orderDetails.address || ""}
                                onChange={(event) => updateOrder({ orderDetails: { ...order.orderDetails, address: event.target.value } })}
                                className="resize-y rounded-xl border border-border bg-surface-0 px-3 py-2 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                            />
                        </label>
                        </div>
                    </section>
                    {order.orderType === "Delivery" && !String(order.orderDetails.address || "").trim() && (
                        <p role="status" className="rounded-[10px] border border-border-warning bg-warning-soft px-3 py-2 text-sm text-warning-text">
                            Delivery address is missing. Confirm it before saving the bill.
                        </p>
                    )}
                    {!order.orderType && <p role="status" className="rounded-[10px] border border-border-warning bg-warning-soft px-3 py-2 text-sm text-warning-text">Choose an order type before adding it to the bill.</p>}

                    <section className="space-y-3" aria-labelledby="paste-items-heading">
                        <div className="flex items-end justify-between gap-3 px-1">
                            <div>
                                <h3 id="paste-items-heading" className="font-bold">Order items</h3>
                                <p className="mt-0.5 text-sm text-text-3">Review menu matches, quantities, prices and chef notes.</p>
                            </div>
                        </div>
                        {order.items.map((item) => {
                            const menuPrice = item.match?.price;
                            const lineTotal = getPasteLineTotal(item);
                            const sourceQuantity = item.sourceQuantity || item.quantity;
                            const messageUnitPrice = item.priceChoice === "message-each"
                                ? item.messagePrice
                                : item.messagePrice / sourceQuantity;
                            const priceMismatch = menuPrice !== undefined && Math.abs(menuPrice - messageUnitPrice) >= 0.01;
                            const status = item.status === "custom"
                                ? { label: "Not in menu", color: "danger" }
                                : item.status === "close" || priceMismatch
                                    ? { label: item.status === "close" ? "Check this match" : "Price differs", color: "warning" }
                                    : { label: "Menu match", color: "success" };
                            const statusStyle = {
                                success: "border-border-success bg-success-soft text-success-text",
                                warning: "border-border-warning bg-warning-soft text-warning-text",
                                danger: "border-border-danger bg-danger-soft text-danger-text",
                            }[status.color];

                            return (
                                <article key={item.id} className={`overflow-hidden rounded-2xl border bg-surface-1 shadow-sm ${status.color === "success" ? "border-border-success" : status.color === "warning" ? "border-border-warning" : "border-border-danger"}`}>
                                    <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5 ${statusStyle}`}>
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-1 text-sm font-bold">{item.quantity}×</span>
                                            <div className="min-w-0">
                                                <p className="truncate font-semibold text-text-1">{item.match?.name || item.name}</p>
                                                <span className="text-xs font-semibold">{status.label}</span>
                                            </div>
                                        </div>
                                        <button type="button" onClick={() => updateOrder({ items: order.items.filter((line) => line.id !== item.id) })} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-danger-text hover:bg-danger-soft">Remove item</button>
                                    </div>
                                    <div className="space-y-4 p-4 sm:p-5">
                                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
                                        <label className="grid gap-1 text-sm">Menu product
                                            <select
                                                value={item.match?.key || "custom"}
                                                onChange={(event) => onChooseMenuItem(item, event.target.value)}
                                                className="min-h-11 min-w-0 rounded-xl border border-border bg-surface-0 px-3 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                                            >
                                                <option value="custom">Custom item — {item.name}</option>
                                                {menuOptions.map((option) => (
                                                    <option key={option.key} value={option.key}>{option.name} · {formatCurrency(option.price)}</option>
                                                ))}
                                            </select>
                                        </label>
                                        <label className="grid gap-1 text-sm">Quantity
                                            <input
                                                type="number"
                                                min="1"
                                                step="1"
                                                value={item.quantity}
                                                onChange={(event) => {
                                                    const quantity = Number.parseInt(event.target.value, 10);
                                                    if (!Number.isSafeInteger(quantity) || quantity <= 0) return;
                                                    updateItem(item.id, (current) => ({ ...current, quantity }));
                                                }}
                                                className="min-h-11 rounded-xl border border-border bg-surface-0 px-3 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                                            />
                                        </label>
                                    </div>
                                    {item.status === "close" && <p className="text-sm">Closest menu item: <strong>{item.match.name}</strong>. Please check the selection.</p>}
                                    {item.match && priceMismatch && <p className="text-sm">Message price {formatCurrency(messageUnitPrice)} each; POS price {formatCurrency(menuPrice)}. Choose which price to use.</p>}
                                    {sourceQuantity > 1 && <p className="text-sm">Message price {formatCurrency(item.messagePrice)} could be for each item or for all {sourceQuantity} items. Confirm below.</p>}
                                    <label className="grid gap-1 text-sm">Price to use
                                        <select
                                            value={item.priceChoice}
                                            onChange={(event) => updateItem(item.id, (current) => ({ ...current, priceChoice: event.target.value }))}
                                            className="min-h-11 w-full rounded-xl border border-border bg-surface-0 px-3 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                                        >
                                            <option value="message-line">Message price is for the whole line ({formatCurrency(item.messagePrice / sourceQuantity)} each)</option>
                                            {sourceQuantity > 1 && <option value="message-each">Message price is for each item ({formatCurrency(item.messagePrice)} each)</option>}
                                            {item.match && <option value="pos">Use POS price ({formatCurrency(menuPrice)} each)</option>}
                                        </select>
                                    </label>
                                    <label className="grid gap-1 text-sm">Chef note
                                        <textarea
                                            rows="2"
                                            value={item.note || ""}
                                            onChange={(event) => updateItem(item.id, (current) => ({ ...current, note: event.target.value }))}
                                            placeholder="Add a short instruction for the kitchen (optional)"
                                            className="resize-y rounded-xl border border-border bg-surface-0 px-3 py-2 text-text-1 focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-focus"
                                        />
                                    </label>
                                    <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                                        <span className="text-text-3">Line total</span>
                                        <span className="font-bold text-text-1">{formatCurrency(lineTotal)}</span>
                                    </div>
                                    </div>
                                </article>
                            );
                        })}
                    </section>
                    {order.items.length === 0 && <p role="status" className="text-sm text-text-3">All items were removed. Add at least one item or cancel this preview.</p>}
                    <div className="rounded-2xl border border-border-strong bg-surface-1 p-4 shadow-sm sm:p-5">
                        <div className="flex items-center justify-between font-semibold">
                            <span>Order total</span>
                            <span>{formatCurrency(total)}</span>
                        </div>
                        {order.declaredTotal !== null && (
                            <div className="mt-2 flex items-center justify-between text-sm text-text-3">
                                <span>Customer total</span>
                                <span>{formatCurrency(order.declaredTotal)}</span>
                            </div>
                        )}
                    </div>
                </div>

                <footer className="flex flex-col-reverse justify-between gap-3 border-t border-border bg-surface-1 px-4 py-4 sm:flex-row sm:items-center sm:px-7">
                    <p className="text-sm text-text-3">Nothing is billed or printed until you add this order.</p>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row">
                        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-text-3 hover:bg-surface-2">Cancel</button>
                        <button type="button" onClick={() => onAddToBill(order)} disabled={!order.orderType || order.items.length === 0} className="min-h-11 rounded-xl bg-accent px-5 text-sm font-bold text-ink shadow-sm hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50">Add to Bill</button>
                    </div>
                </footer>
            </section>
        </div>
    );
};

export default PasteOrderPreview;
