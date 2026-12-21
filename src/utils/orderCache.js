let cachedOrders = [];
let cacheRevision = 0;

export const readCachedOrders = () => cachedOrders;

export const getCachedOrdersRevision = () => cacheRevision;

export const replaceCachedOrders = (orders, detail) => {
    if (!Array.isArray(orders)) throw new TypeError("POS orders must be a list.");
    cachedOrders = [...orders];
    cacheRevision += 1;
    if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("tyep-orders-updated", { detail }));
    }
    return cachedOrders;
};
