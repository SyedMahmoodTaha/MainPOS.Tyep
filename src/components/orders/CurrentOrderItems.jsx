import { FaMinus, FaPlus } from "react-icons/fa6";
import { FaRegStickyNote, FaShoppingCart } from "react-icons/fa";

const CurrentOrderItems = ({
    cart,
    isEditingExistingOrder,
    orderType,
    kotPrintHistory,
    orderListRef,
    formatCurrency,
    onOpenItemNote,
    onRemoveOne,
    onSetItemQuantity,
    onAddItem,
}) => (
    <>
        {isEditingExistingOrder && orderType === "Table" && kotPrintHistory.length > 0 && (
            <details open className="mt-3 rounded-[12px] border border-border bg-surface-0 px-3 py-2">
                <summary className="cursor-pointer text-xs font-semibold text-text-2">
                    KOT print history ({kotPrintHistory.length})
                </summary>
                <div className="mt-2 max-h-24 space-y-2 overflow-y-auto text-xs text-text-3">
                    {[...kotPrintHistory].reverse().map((entry, index) => {
                        const printedAt = new Date(entry.printedAt);
                        const printedTime = Number.isNaN(printedAt.getTime()) ? "Time unavailable" : printedAt.toLocaleString();
                        const itemSummary = (entry.items || []).map((item) => `${item.quantity} × ${item.name}`).join(", ");
                        return (
                            <div key={`${entry.printedAt}-${index}`} className="flex justify-between gap-3">
                                <time dateTime={entry.printedAt} className="shrink-0">{printedTime}</time>
                                <span className="truncate text-right" title={itemSummary}>{itemSummary || "KOT printed"}</span>
                            </div>
                        );
                    })}
                </div>
            </details>
        )}

        <div ref={orderListRef} className="scrollbar-hide min-h-0 flex-1 overflow-y-auto py-4">
            {cart.length === 0 ? (
                <div className="flex h-full min-h-48 flex-col items-center justify-center text-center text-text-3">
                    <FaShoppingCart className="mb-3 size-8" />
                    <p>Your order is empty</p>
                    <p className="mt-1 text-sm">Select an item from the menu to add it.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {cart.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex min-w-0 items-center gap-2">
                                    <p className="truncate font-medium">{item.name}</p>
                                    <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-text-2" aria-label={`${item.quantity} selected`}>
                                        ×{item.quantity}
                                    </span>
                                </div>
                                <p className="text-sm text-text-3">
                                    {formatCurrency(item.price)} each
                                    {item.lineTotal !== undefined && <> · {formatCurrency(item.lineTotal)} line total</>}
                                </p>
                                {item.note && <p className="truncate text-xs italic text-text-3">Note: {item.note}</p>}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <button type="button" onClick={(event) => onOpenItemNote(item, event)} className={`flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${item.note ? "border-border-accent bg-accent text-ink" : "border-border bg-transparent text-text-3 hover:bg-surface-2 hover:text-text-1"}`} aria-label={`Add note for ${item.name}`} title="Add item note">
                                    <FaRegStickyNote className="size-3" />
                                </button>
                                <div role="group" aria-label={`Quantity controls for ${item.name}`} className="flex min-h-11 items-center rounded-[12px] border border-border bg-surface-0">
                                    <button type="button" onClick={() => onRemoveOne(item)} className="flex min-h-11 min-w-11 items-center justify-center rounded-l-[11px] border-r border-border text-text-2 hover:bg-surface-2 hover:text-text-1 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label={`Remove one ${item.name}`}>
                                        <FaMinus className="size-3" />
                                    </button>
                                    <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        value={item.quantity}
                                        onChange={(event) => onSetItemQuantity(item.id, event.target.value)}
                                        aria-label={`Quantity of ${item.name}`}
                                        className="quantity-input min-h-11 w-11 border-0 bg-transparent px-1 py-1 text-center text-sm text-text-1 outline-none focus-visible:ring-2 focus-visible:ring-focus"
                                    />
                                    <button type="button" onClick={() => onAddItem(item)} className="flex min-h-11 min-w-11 items-center justify-center rounded-r-[11px] border-l border-border text-text-2 hover:bg-surface-2 hover:text-text-1 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label={`Add one ${item.name}`}>
                                        <FaPlus className="size-3" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    </>
);

export default CurrentOrderItems;
