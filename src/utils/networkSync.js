import { replaceCachedOrders } from "./orderCache";
import {
    clearLegacyHeldOrdersAfterSync,
    mergeHeldOrderLists,
    readLegacyHeldOrdersForSync,
    replaceCachedHeldOrders,
} from "./heldOrderStorage";

const SYNC_STORAGE_KEY = "tyep-sync-settings-v1";
const SYNC_CLIENT_TOKEN_KEY = "tyep-sync-client-token-v1";
const SYNC_CLIENT_NAME_KEY = "tyep-sync-client-name-v1";
const PENDING_SYNC_KEY = "tyep-sync-pending-v1";
let clientSocket = null;
let reconnectTimer = null;
let reconnectDelay = 1000;
let activeClientSettings = null;
let pendingClientOrderSync = null;
let unsavedClientOrderState = null;
let pendingHeldOrdersSync = null;
let unsavedClientHeldOrders = [];

const setClientSyncStatus = (status) => {
    window.__tyepSyncStatus = status;
    window.dispatchEvent(new Event("tyep-sync-status-updated"));
};

const getSyncClientName = () => {
    let name = localStorage.getItem(SYNC_CLIENT_NAME_KEY);
    if (!name) {
        name = `POS-${crypto.randomUUID().slice(0, 8)}`;
        localStorage.setItem(SYNC_CLIENT_NAME_KEY, name);
    }
    return name;
};

const readPendingUpdates = () => {
    try {
        const value = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY));
        return value && typeof value === "object" ? value : {};
    } catch (error) {
        console.error("Could not read pending POS sync updates:", error);
        return {};
    }
};

const writePendingUpdates = (updates) => {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(updates));
};

const settlePendingClientOrders = (error, hostOrders = []) => {
    const pending = pendingClientOrderSync;
    if (!pending) return;
    pendingClientOrderSync = null;
    if (pending.timer !== null) window.clearTimeout(pending.timer);
    if (error) {
        unsavedClientOrderState = {
            orders: pending.update.orders,
            deletedOrderIds: pending.update.deletedOrderIds || [],
            updateId: pending.update.updateId,
            fingerprint: pending.fingerprint,
        };
        if (pending.waiters.length === 0) {
            window.dispatchEvent(new CustomEvent("tyep-orders-storage-error", {
                detail: { message: error instanceof Error ? error.message : String(error) },
            }));
        }
        for (const waiter of pending.waiters) waiter.reject(error);
        return;
    }
    unsavedClientOrderState = null;
    for (const waiter of pending.waiters) waiter.resolve(hostOrders);
};

const mergeUnsavedClientOrders = (hostOrders) => {
    const clientState = pendingClientOrderSync?.update || unsavedClientOrderState;
    if (!clientState) return hostOrders;
    const deletedIds = new Set((clientState.deletedOrderIds || []).map(String));
    const clientOrderIds = new Set(clientState.orders.map((order) => String(order.id)));
    return [
        ...clientState.orders,
        ...hostOrders.filter((order) => !deletedIds.has(String(order.id)) && !clientOrderIds.has(String(order.id))),
    ];
};

const migratePendingClientOrders = () => {
    const updates = readPendingUpdates();
    const legacyUpdate = updates["orders-sync"];
    if (!legacyUpdate) return;
    if (!Array.isArray(legacyUpdate.orders)) {
        throw new Error("A saved client order update is invalid and has not been removed.");
    }
    unsavedClientOrderState = {
        orders: legacyUpdate.orders,
        deletedOrderIds: Array.isArray(legacyUpdate.deletedOrderIds) ? legacyUpdate.deletedOrderIds : [],
    };
    if (!pendingClientOrderSync) {
        pendingClientOrderSync = {
            update: { ...legacyUpdate, type: "orders-sync", from: "client" },
            waiters: [],
            sentSocket: null,
            timer: null,
        };
    }
    delete updates["orders-sync"];
    writePendingUpdates(updates);
};

export const getSyncSettings = async () => {
    let settings = null;
    if (window.tyepDesktop?.getSyncSettings) {
        try {
            const desktopSettings = await window.tyepDesktop.getSyncSettings();
            if (desktopSettings) {
                localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(desktopSettings));
                settings = desktopSettings;
            }
        } catch (error) {
            console.error("Could not load desktop sync settings:", error);
        }
    }

    if (!settings) {
        try {
            const value = localStorage.getItem(SYNC_STORAGE_KEY);
            settings = value ? JSON.parse(value) : { mode: "standalone", host: "", port: 4099 };
        } catch (error) {
            console.error("Could not parse saved sync settings:", error);
            settings = { mode: "standalone", host: "", port: 4099 };
        }
    }
    if (settings?.mode === "client") migratePendingClientOrders();
    return settings;
};

export const setSyncSettings = async (settings) => {
    const next = {
        mode: settings?.mode || "standalone",
        host: settings?.host || "",
        port: Number(settings?.port || 4099),
        enabled: Boolean(settings?.enabled),
    };
    let reconnectToNewHost = false;
    try {
        const previous = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY) || "{}");
        if (previous.mode === "client" && next.mode === "client"
            && (previous.host !== next.host || Number(previous.port) !== next.port)) {
            migratePendingClientOrders();
            localStorage.removeItem(SYNC_CLIENT_TOKEN_KEY);
            writePendingUpdates({});
            reconnectToNewHost = true;
        }
    } catch (error) {
        console.error("Could not compare saved sync settings:", error);
    }
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(next));
    if (window.tyepDesktop?.setSyncSettings) await window.tyepDesktop.setSyncSettings(next);
    if (reconnectToNewHost || next.mode !== "client" || !next.enabled) disconnectSyncClient();
    if (next.enabled && next.mode === "client") connectSyncClient(next);
    return next;
};

const sendPendingUpdates = () => {
    if (!clientSocket || clientSocket.readyState !== WebSocket.OPEN || window.__tyepSyncStatus !== "connected") return;
    migratePendingClientOrders();
    for (const update of Object.values(readPendingUpdates())) {
        clientSocket.send(JSON.stringify(update));
    }
    if (pendingClientOrderSync && pendingClientOrderSync.sentSocket !== clientSocket) {
        clientSocket.send(JSON.stringify(pendingClientOrderSync.update));
        pendingClientOrderSync.sentSocket = clientSocket;
    }
};

const queueUpdate = (type, payload) => {
    const updates = readPendingUpdates();
    const key = type === "customer-notes-sync" ? `${type}:${payload.customerId}` : type;
    updates[key] = {
        type,
        ...payload,
        updateId: crypto.randomUUID(),
        from: "client",
    };
    writePendingUpdates(updates);
    sendPendingUpdates();
    if ((!clientSocket || clientSocket.readyState === WebSocket.CLOSED) && activeClientSettings) {
        openSyncClient(activeClientSettings);
    }
};

export const pushOrdersToHost = async (orders, deletedOrderIds = []) => {
    if (!Array.isArray(orders)) throw new TypeError("POS orders must be a list.");
    const settings = await getSyncSettings();
    if (settings?.mode === "client") {
        if (!settings.enabled || !settings.host) {
            throw new Error("The client is not connected to a host. This order was not saved.");
        }
        migratePendingClientOrders();
        const deletedIds = [...new Set([
            ...(unsavedClientOrderState?.deletedOrderIds || []),
            ...(pendingClientOrderSync?.update.deletedOrderIds || []),
            ...deletedOrderIds,
        ].map(String))];
        const fingerprint = JSON.stringify([orders, deletedIds]);
        const update = {
            type: "orders-sync",
            orders,
            deletedOrderIds: deletedIds,
            syncedAt: new Date().toISOString(),
            updateId: unsavedClientOrderState?.fingerprint === fingerprint
                ? unsavedClientOrderState.updateId
                : crypto.randomUUID(),
            from: "client",
        };
        unsavedClientOrderState = { orders, deletedOrderIds: deletedIds, updateId: update.updateId, fingerprint };
        if (!clientSocket || clientSocket.readyState !== WebSocket.OPEN || window.__tyepSyncStatus !== "connected") {
            throw new Error("The host is unavailable. This order was not saved.");
        }
        activeClientSettings = settings;
        return new Promise((resolve, reject) => {
            const waiters = pendingClientOrderSync?.waiters || [];
            if (pendingClientOrderSync && pendingClientOrderSync.timer !== null) {
                window.clearTimeout(pendingClientOrderSync.timer);
            }
            const pending = {
                update,
                fingerprint,
                waiters: [...waiters, { resolve, reject }],
                sentSocket: clientSocket,
                timer: null,
            };
            pending.timer = window.setTimeout(() => {
                if (pendingClientOrderSync !== pending) return;
                settlePendingClientOrders(new Error("The host did not confirm the order. Check the connection before trying again."));
            }, 10000);
            pendingClientOrderSync = pending;
            try {
                clientSocket.send(JSON.stringify(update));
            } catch (error) {
                settlePendingClientOrders(error);
            }
        });
    }
    if (!settings?.enabled) return;
    if (settings.mode === "host" && window.tyepDesktop?.syncOrders) {
        try {
            await window.tyepDesktop.syncOrders(orders);
        } catch (error) {
            console.error("Could not push orders to host:", error);
            throw error;
        }
    }
};

export const pushSharedDataToHost = async (type, payload) => {
    if (type === "orders-sync") {
        return pushOrdersToHost(payload?.orders, payload?.deletedOrderIds || []);
    }
    try {
        const settings = await getSyncSettings();
        if (!settings?.enabled || settings.mode !== "client" || !settings.host) return;
        activeClientSettings = settings;
        queueUpdate(type, payload);
    } catch (error) {
        console.error(`Could not push ${type} to host:`, error);
    }
};

export const pushHeldOrdersToHost = async (heldOrders, { migrateLegacy = false } = {}) => {
    if (!Array.isArray(heldOrders)) throw new TypeError("Held orders must be a list.");
    const settings = await getSyncSettings();
    if (!settings?.enabled || settings.mode !== "client" || !settings.host) {
        throw new Error("The client is not connected to a host. This held order was not saved.");
    }
    unsavedClientHeldOrders = heldOrders;
    if (!clientSocket || clientSocket.readyState !== WebSocket.OPEN || window.__tyepSyncStatus !== "connected") {
        throw new Error("The host is unavailable. This held order was not saved.");
    }
    activeClientSettings = settings;
    const update = {
        type: "held-orders-sync",
        heldOrders,
        updateId: crypto.randomUUID(),
        from: "client",
    };
    return new Promise((resolve, reject) => {
        const waiters = pendingHeldOrdersSync?.waiters || [];
        if (pendingHeldOrdersSync) window.clearTimeout(pendingHeldOrdersSync.timer);
        const pending = {
            update,
            waiters: [...waiters, { resolve, reject }],
            migrateLegacy,
            timer: null,
        };
        pending.timer = window.setTimeout(() => {
            if (pendingHeldOrdersSync !== pending) return;
            settlePendingHeldOrders(new Error("The host did not confirm the held order. Check the connection before trying again."));
        }, 10000);
        pendingHeldOrdersSync = pending;
        try {
            clientSocket.send(JSON.stringify(update));
        } catch (error) {
            settlePendingHeldOrders(error);
        }
    });
};

const settlePendingHeldOrders = (error, confirmedHeldOrders = []) => {
    const pending = pendingHeldOrdersSync;
    if (!pending) return;
    pendingHeldOrdersSync = null;
    window.clearTimeout(pending.timer);
    if (error) {
        unsavedClientHeldOrders = pending.update.heldOrders;
        window.dispatchEvent(new CustomEvent("tyep-held-orders-sync-error", {
            detail: { message: error instanceof Error ? error.message : String(error) },
        }));
        for (const waiter of pending.waiters) waiter.reject(error);
        return;
    }
    unsavedClientHeldOrders = [];
    if (pending.migrateLegacy) clearLegacyHeldOrdersAfterSync();
    for (const waiter of pending.waiters) waiter.resolve(confirmedHeldOrders);
};

export const disconnectSyncClient = () => {
    const socket = clientSocket;
    clientSocket = null;
    activeClientSettings = null;
    window.__tyepSyncSocket = null;
    settlePendingClientOrders(new Error("The host connection ended before the order was confirmed."));
    settlePendingHeldOrders(new Error("The host connection ended before the held order was confirmed."));
    setClientSyncStatus("disconnected");
    if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
};

const scheduleSyncReconnect = () => {
    if (!activeClientSettings || reconnectTimer !== null) return;
    const delay = reconnectDelay;
    reconnectDelay = Math.min(reconnectDelay * 2, 30000);
    reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (activeClientSettings) openSyncClient(activeClientSettings);
    }, delay);
};

export const applySyncSnapshot = async (snapshot, persist = true) => {
    if (snapshot?.type !== "sync-state" || snapshot.version !== 1
        || !Array.isArray(snapshot.orders)
        || (snapshot.heldOrders !== undefined && !Array.isArray(snapshot.heldOrders))) {
        console.error("Ignoring an unsupported POS sync snapshot.");
        return;
    }
    if (typeof snapshot.appVersion === "string" && window.tyepDesktop?.getAppVersion) {
        try {
            const localVersion = await window.tyepDesktop.getAppVersion();
            window.dispatchEvent(new CustomEvent("tyep-sync-version", {
                detail: { localVersion, hostVersion: snapshot.appVersion },
            }));
        } catch (error) {
            console.error("Could not compare the sync host and client versions:", error);
        }
    }

    const pendingUpdates = readPendingUpdates();
    if (snapshot.ackUpdateId) {
        for (const [key, update] of Object.entries(pendingUpdates)) {
            if (update.updateId === snapshot.ackUpdateId) {
                if (update.type === "held-orders-sync") clearLegacyHeldOrdersAfterSync();
                delete pendingUpdates[key];
            }
        }
        writePendingUpdates(pendingUpdates);
        if (pendingClientOrderSync?.update.updateId === snapshot.ackUpdateId) {
            settlePendingClientOrders(null, snapshot.orders);
        }
        if (pendingHeldOrdersSync?.update.updateId === snapshot.ackUpdateId) {
            settlePendingHeldOrders(null, snapshot.heldOrders || []);
        }
    }

    if (persist && window.tyepDesktop?.applySyncState) {
        try {
            await window.tyepDesktop.applySyncState(snapshot);
        } catch (error) {
            console.error("Could not persist POS data from sync host:", error);
            return;
        }
    } else if (!window.tyepDesktop) {
        localStorage.setItem("tyep-catalog-v1", JSON.stringify(snapshot.catalog));
        localStorage.setItem("tyep-tables-v1", JSON.stringify(snapshot.tables));
        if (Array.isArray(snapshot.shopStaff)) localStorage.setItem("tyep-shop-staff-v1", JSON.stringify(snapshot.shopStaff));
    }

    try {
        const currentUser = JSON.parse(sessionStorage.getItem("tyep-auth-user"));
        if (currentUser) {
            const syncedUser = snapshot.users.find((user) => user.username === currentUser.username);
            if (!syncedUser || syncedUser.role !== currentUser.role) {
                sessionStorage.removeItem("tyep-auth-user");
                await window.tyepDesktop?.signOut?.();
                window.location.reload();
                return;
            }
        }
    } catch (error) {
        console.error("Could not reconcile the signed-in user with sync data:", error);
    }

    localStorage.setItem("tyep-catalog-v1", JSON.stringify(snapshot.catalog));
    localStorage.setItem("tyep-tables-v1", JSON.stringify(snapshot.tables));
    if (Array.isArray(snapshot.shopStaff)) localStorage.setItem("tyep-shop-staff-v1", JSON.stringify(snapshot.shopStaff));
    const syncSettings = await getSyncSettings();
    const legacyHeldOrders = syncSettings.mode === "client" ? readLegacyHeldOrdersForSync() : [];
    const pendingHeldOrders = pendingHeldOrdersSync?.update.heldOrders || [];
    const heldOrders = mergeHeldOrderLists(snapshot.heldOrders || [], legacyHeldOrders, unsavedClientHeldOrders, pendingHeldOrders);
    replaceCachedOrders(mergeUnsavedClientOrders(snapshot.orders));
    replaceCachedHeldOrders(heldOrders);
    if (legacyHeldOrders.length) {
        void pushHeldOrdersToHost(heldOrders, { migrateLegacy: true }).catch((error) => {
            console.error("Could not move older held orders to the host:", error);
        });
    }
    localStorage.setItem("tyep-printer-settings-v1", JSON.stringify(snapshot.printerSettings));
    if (snapshot.printerSettings?.businessProfile) {
        localStorage.setItem("tyep-business-profile-v1", JSON.stringify({
            ...snapshot.printerSettings.businessProfile,
            schemaVersion: 1,
        }));
        window.dispatchEvent(new Event("tyep-business-profile-updated"));
    }
    window.dispatchEvent(new Event("tyep-catalog-updated"));
    window.dispatchEvent(new Event("tyep-shop-staff-updated"));
    window.dispatchEvent(new Event("tyep-customers-updated"));
    window.dispatchEvent(new Event("tyep-printer-settings-updated"));
    window.dispatchEvent(new Event("tyep-sync-state-applied"));
    sendPendingUpdates();
};

const openSyncClient = (settings) => {
    if (!settings?.enabled || settings.mode !== "client" || !settings.host) return;
    if (clientSocket && clientSocket.readyState < WebSocket.CLOSING) return;

    let socket;
    try {
        socket = new WebSocket(`ws://${settings.host}:${settings.port}`);
    } catch (error) {
        console.error("Could not connect to POS sync host:", error);
        scheduleSyncReconnect();
        return;
    }
    clientSocket = socket;
    window.__tyepSyncSocket = socket;
    setClientSyncStatus("connecting");
    socket.addEventListener("open", () => {
        reconnectDelay = 1000;
        const token = localStorage.getItem(SYNC_CLIENT_TOKEN_KEY);
        if (token) {
            socket.send(JSON.stringify({ type: "authenticate", token }));
            setClientSyncStatus("authenticating");
        } else {
            socket.send(JSON.stringify({ type: "connection-request", clientName: getSyncClientName() }));
            setClientSyncStatus("requesting-approval");
        }
    });

    socket.addEventListener("message", (event) => {
        try {
            const payload = JSON.parse(event.data);
            if (payload?.type === "connection-pending") {
                setClientSyncStatus("waiting-approval");
                return;
            }
            if (payload?.type === "sync-authorized") {
                if (payload.token) localStorage.setItem(SYNC_CLIENT_TOKEN_KEY, payload.token);
                setClientSyncStatus("connected");
                sendPendingUpdates();
                return;
            }
            if (payload?.type === "auth-rejected" || payload?.type === "auth-required") {
                localStorage.removeItem(SYNC_CLIENT_TOKEN_KEY);
                settlePendingClientOrders(new Error("The host did not authorize this PC. The order was not confirmed."));
                settlePendingHeldOrders(new Error("The host did not authorize this PC. The held order was not confirmed."));
                activeClientSettings = null;
                setClientSyncStatus("not-approved");
                return;
            }
            if (payload?.type === "sync-state" && window.__tyepSyncStatus === "connected") {
                void applySyncSnapshot(payload);
            }
        } catch (error) {
            console.error("Could not process data from POS sync host:", error);
        }
    });

    socket.addEventListener("close", (event) => {
        settlePendingClientOrders(new Error("The host connection ended before the order was confirmed."));
        settlePendingHeldOrders(new Error("The host connection ended before the held order was confirmed."));
        if (clientSocket === socket) {
            clientSocket = null;
            window.__tyepSyncSocket = null;
        }
        if (event.code === 4001) {
            activeClientSettings = null;
            setClientSyncStatus("disconnected-by-host");
            return;
        }
        if (event.code === 4003) {
            activeClientSettings = null;
            localStorage.removeItem(SYNC_CLIENT_TOKEN_KEY);
            setClientSyncStatus("not-approved");
            return;
        }
        setClientSyncStatus("disconnected");
        scheduleSyncReconnect();
    });

    socket.addEventListener("error", () => {
        console.warn("POS sync host is unavailable on this network");
    });
};

export const connectSyncClient = (settings) => {
    if (!settings?.enabled || settings.mode !== "client" || !settings.host) {
        disconnectSyncClient();
        return;
    }
    if (clientSocket && clientSocket.readyState < WebSocket.CLOSING) return;
    activeClientSettings = settings;
    openSyncClient(settings);
};
