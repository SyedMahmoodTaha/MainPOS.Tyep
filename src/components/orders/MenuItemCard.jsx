import { memo } from "react";

const MenuItemCard = memo(({ menuItem, selectedQuantity, onSelect, formatCurrency }) => (
    <button
        type="button"
        onClick={(event) => onSelect(menuItem, event)}
        className="group flex min-h-[44px] min-w-0 flex-col rounded-[8px] bg-surface-1 p-2 text-left transition-[transform,background-color,color] duration-150 motion-reduce:transition-none hover:bg-surface-2 active:scale-[0.98] active:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    >
        <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] uppercase tracking-wider text-text-3">{menuItem.category}</p>
            <div className="flex items-center gap-2">
                {selectedQuantity > 0 && (
                    <span key={selectedQuantity} className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-ink" aria-label={`${selectedQuantity} selected`}>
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
        <div className="mt-1 flex min-h-[32px] items-start gap-2">
            <h3 className="min-w-0 flex-1 overflow-hidden text-[13px] font-semibold leading-[16px] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]" title={menuItem.name}>{menuItem.name}</h3>
        </div>
        <span className="mt-auto self-end whitespace-nowrap font-semibold">{formatCurrency(menuItem.price)}</span>
    </button>
));

MenuItemCard.displayName = "MenuItemCard";

export default MenuItemCard;
