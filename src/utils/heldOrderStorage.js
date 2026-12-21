const LEGACY_HELD_ORDERS_KEY = "tyep-held-orders";
let cachedHeldOrders = [];
let legacyHeldOrdersForSync = [];

export const readCachedHeldOrders = () => cachedHeldOrders;

export const replaceCachedHeldOrders = (heldOrders) => {
    if (!Array.isArray(heldOrders)) throw new TypeError("Held orders must be a list.");
    cachedHeldOrders = [...heldOrders];
    if (typeof window !== "undefined") window.dispatchEvent(new Event("tyep-held-orders-updated"));
    return cachedHeldOrders;
};

const readLegacyHeldOrders = () => {
    if (typeof localStorage === "undefined") return [];
    const serializedOrders = localStorage.getItem(LEGACY_HELD_ORDERS_KEY);
    if (!serializedOrders) return [];
    const heldOrders = JSON.parse(serializedOrders);
    if (!Array.isArray(heldOrders)) throw new Error("Saved held orders are not a list.");
    if (heldOrders.some((order) => !order || typeof order !== "object" || order.id === undefined || !Array.isArray(order.cart))) {
        throw new Error("Saved held orders contain an invalid order.");
    }
    return heldOrders;
};

export const mergeHeldOrderLists = (...lists) => {
    const byId = new Map();
    for (const list of lists) {
        for (const order of list) {
            if (!order || order.id === undefined || order.id === null) continue;
            byId.set(String(order.id), order);
        }
    }
    return [...byId.values()];
};

export const readLegacyHeldOrdersForSync = () => {
    if (!legacyHeldOrdersForSync.length) legacyHeldOrdersForSync = readLegacyHeldOrders();
    return legacyHeldOrdersForSync;
};

export const clearLegacyHeldOrdersAfterSync = () => {
    if (typeof localStorage !== "undefined") localStorage.removeItem(LEGACY_HELD_ORDERS_KEY);
    legacyHeldOrdersForSync = [];
};

export const hydrateHeldOrdersFromDb = async ({ clientMode = false } = {}) => {
    if (clientMode) {
        legacyHeldOrdersForSync = readLegacyHeldOrders();
        return replaceCachedHeldOrders(legacyHeldOrdersForSync);
    }
    if (!window.tyepDesktop?.getHeldOrders) return readCachedHeldOrders();

    const databaseOrders = await window.tyepDesktop.getHeldOrders();
    if (!Array.isArray(databaseOrders)) throw new Error("SQLite returned an invalid held-order list.");
    const legacyOrders = readLegacyHeldOrders();
    const mergedOrders = mergeHeldOrderLists(databaseOrders, legacyOrders);
    const savedOrders = mergedOrders.length !== databaseOrders.length
        ? await window.tyepDesktop.saveHeldOrders(mergedOrders)
        : databaseOrders;
    if (!Array.isArray(savedOrders)) throw new Error("SQLite did not confirm the saved held orders.");
    if (legacyOrders.length) clearLegacyHeldOrdersAfterSync();
    return replaceCachedHeldOrders(savedOrders);
};

export const saveHeldOrdersToDb = async (heldOrders) => {
    if (!Array.isArray(heldOrders)) throw new TypeError("Held orders must be a list.");
    if (!window.tyepDesktop?.saveHeldOrders) return heldOrders;
    const savedOrders = await window.tyepDesktop.saveHeldOrders(heldOrders);
    if (!Array.isArray(savedOrders)) throw new Error("SQLite did not confirm the saved held orders.");
    return savedOrders;
};
