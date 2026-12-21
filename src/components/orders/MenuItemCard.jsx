import { memo } from "react";

const MenuItemCard = memo(({ menuItem, selectedQuantity, onSelect, formatCurrency }) => (
    <button
        type="button"
        onClick={(event) => onSelect(menuItem, event)}
        className="group flex min-h-[132px] min-w-0 flex-col rounded-[8px] bg-surface-1 p-4 text-left transition-[transform,background-color,color] duration-100 hover:bg-surface-2 active:scale-[0.98] active:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    >
        <div className="flex items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-wider text-text-3">{menuItem.category}</p>
            <div className="flex items-center gap-2">
                {selectedQuantity > 0 && (
                    <span key={selectedQuantity} className="animate-selected-badge rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-ink" aria-label={`${selectedQuantity} selected`}>
                        ×{selectedQuantity}
                    </span>
                )}
                <span
                    title={menuItem.diet === "veg" ? "Vegetarian" : "Non-vegetarian"}
                    aria-label={menuItem.diet === "veg" ? "Vegetarian" : "Non-vegetarian"}
                    className={`size-3 rounded-full ${menuItem.diet === "veg" ? "bg-success" : "bg-danger"}`}
                />
            </div>
        </div>
        <div className="mt-3 flex items-start gap-3">
            <h3 className="min-w-0 flex-1 break-normal whitespace-normal text-sm font-semibold leading-tight sm:text-base">{menuItem.name}</h3>
        </div>
        <span className="mt-auto self-end whitespace-nowrap font-semibold">{formatCurrency(menuItem.price)}</span>
    </button>
));

MenuItemCard.displayName = "MenuItemCard";

export default MenuItemCard;
