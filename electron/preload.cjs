const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tyepDesktop", {
    logRendererError: (error) => ipcRenderer.invoke("tyep:log-renderer-error", error),
    onAppError: (callback) => {
        const listener = (_event, error) => callback(error);
        ipcRenderer.on("tyep:app-error", listener);
        return () => ipcRenderer.removeListener("tyep:app-error", listener);
    },
    readClipboardText: () => ipcRenderer.invoke("tyep:read-clipboard-text"),
    authenticate: (credentials) => ipcRenderer.invoke("tyep:authenticate", credentials),
    getAccountSetupStatus: () => ipcRenderer.invoke("tyep:get-account-setup-status"),
    createInitialAdmin: (account) => ipcRenderer.invoke("tyep:create-initial-admin", account),
    signOut: () => ipcRenderer.invoke("tyep:sign-out"),
    getAppVersion: () => ipcRenderer.invoke("tyep:get-app-version"),
    getUpdateState: () => ipcRenderer.invoke("tyep:get-update-state"),
    getAppInfo: () => ipcRenderer.invoke("tyep:get-app-info"),
    checkForUpdates: () => ipcRenderer.invoke("tyep:check-for-updates"),
    downloadUpdate: () => ipcRenderer.invoke("tyep:download-update"),
    installUpdate: () => ipcRenderer.invoke("tyep:install-update"),
    onUpdateStatus: (callback) => {
        const listener = (_event, status) => callback(status);
        ipcRenderer.on("tyep:update-status", listener);
        return () => ipcRenderer.removeListener("tyep:update-status", listener);
    },
    onUpdateReady: (callback) => {
        const listener = () => callback();
        ipcRenderer.on("tyep:update-ready", listener);
        return () => ipcRenderer.removeListener("tyep:update-ready", listener);
    },
    getUsers: () => ipcRenderer.invoke("tyep:get-users"),
    getLoginUsers: () => ipcRenderer.invoke("tyep:get-login-users"),
    getStaffUsers: () => ipcRenderer.invoke("tyep:get-staff-users"),
    getMyAccount: () => ipcRenderer.invoke("tyep:get-my-account"),
    updateMyAccount: (account) => ipcRenderer.invoke("tyep:update-my-account", account),
    getShopStaff: () => ipcRenderer.invoke("tyep:get-shop-staff"),
    setShopStaff: (staff) => ipcRenderer.invoke("tyep:set-shop-staff", staff),
    setUsers: (users) => ipcRenderer.invoke("tyep:set-users", users),
    printOrder: (payload) => ipcRenderer.invoke("tyep:print-order", payload),
    getPrinters: () => ipcRenderer.invoke("tyep:get-printers"),
    getPerformanceSettings: () => ipcRenderer.invoke("tyep:get-performance-settings"),
    setPerformanceSettings: (settings) => ipcRenderer.invoke("tyep:set-performance-settings", settings),
    getPrinterSettings: () => ipcRenderer.invoke("tyep:get-printer-settings"),
    setPrinterSettings: (settings) => ipcRenderer.invoke("tyep:set-printer-settings", settings),
    openLastPrintPicture: () => ipcRenderer.invoke("tyep:open-last-print-picture"),
    exportSalesReport: (payload) => ipcRenderer.invoke("tyep:export-sales-report", payload),
    getCatalog: () => ipcRenderer.invoke("tyep:get-catalog"),
    saveCatalog: (catalog) => ipcRenderer.invoke("tyep:save-catalog", catalog),
    getTables: () => ipcRenderer.invoke("tyep:get-tables"),
    saveTables: (tables) => ipcRenderer.invoke("tyep:save-tables", tables),
    getOrders: () => ipcRenderer.invoke("tyep:get-orders"),
    saveOrders: (orders) => ipcRenderer.invoke("tyep:save-orders", orders),
    getHeldOrders: () => ipcRenderer.invoke("tyep:get-held-orders"),
    saveHeldOrders: (heldOrders) => ipcRenderer.invoke("tyep:save-held-orders", heldOrders),
    onOrdersSynced: (callback) => {
        const listener = (_event, orders) => callback(orders);
        ipcRenderer.on("tyep:orders-synced", listener);
        return () => ipcRenderer.removeListener("tyep:orders-synced", listener);
    },
    getCustomers: () => ipcRenderer.invoke("tyep:get-customers"),
    getCustomerByPhone: (phone) => ipcRenderer.invoke("tyep:get-customer-by-phone", phone),
    saveCustomerNotes: ({ customerId, notes }) => ipcRenderer.invoke("tyep:save-customer-notes", { customerId, notes }),
    prepareCleanWindowsData: () => ipcRenderer.invoke("tyep:prepare-clean-windows-data"),
    getSyncSettings: () => ipcRenderer.invoke("tyep:get-sync-settings"),
    getSyncStatus: () => ipcRenderer.invoke("tyep:get-sync-status"),
    disconnectSyncClient: (clientId) => ipcRenderer.invoke("tyep:disconnect-sync-client", clientId),
    approveSyncClient: (requestId) => ipcRenderer.invoke("tyep:approve-sync-client", requestId),
    rejectSyncClient: (requestId) => ipcRenderer.invoke("tyep:reject-sync-client", requestId),
    revokeSyncClient: (clientId) => ipcRenderer.invoke("tyep:revoke-sync-client", clientId),
    setSyncSettings: (settings) => ipcRenderer.invoke("tyep:set-sync-settings", settings),
    syncOrders: (orders) => ipcRenderer.invoke("tyep:sync-orders", orders),
    applySyncState: (snapshot) => ipcRenderer.invoke("tyep:apply-sync-state", snapshot),
    onSyncState: (callback) => {
        const listener = (_event, snapshot) => callback(snapshot);
        ipcRenderer.on("tyep:sync-state", listener);
        return () => ipcRenderer.removeListener("tyep:sync-state", listener);
    },
});