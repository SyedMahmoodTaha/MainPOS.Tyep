import { getCurrentUser } from "./auth";
import { DEFAULT_FIELD_LABELS, defaultBillTemplates, readLocalBillTemplates } from "./billTemplates";
import { readCatalogAsync, saveCatalog } from "./catalog";
import { consumeIngredientsForOrder } from "./inventory";
import { getSyncSettings, pushOrdersToHost } from "./networkSync";
import { getCachedOrdersRevision, readCachedOrders, replaceCachedOrders } from "./orderCache";
import { notifyUser } from "./interactions";
import { getCartLineTotal } from "./billMath";

export const ORDERS_STORAGE_KEY = "tyep-orders-v2";
const LEGACY_ORDERS_STORAGE_KEY = "tyep-orders";
const BILL_SEQUENCE_STORAGE_KEY = "tyep-bill-sequence-v2";
const TOKEN_SEQUENCE_STORAGE_KEY = "tyep-token-sequence-v1";
const BUSINESS_DAY_START_HOUR = 3;
const THERMAL_PRINTABLE_WIDTH_MM = { 58: 48, 80: 72 };

const WEB_PRINTER_SETTINGS_KEY = "tyep-printer-settings-v1";
const WEB_SYNC_SETTINGS_KEY = "tyep-sync-settings-v1";
let orderWriteChain = Promise.resolve();
const normalizeDotsPerLine = (value, fallback = 576) => (
    [576, 512, 384].includes(Number(value)) ? Number(value) : fallback
);
const normalizePrintDarkness = (value, fallback = 50) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : fallback;
};

const defaultReceiptOptions = {
    logo: true,
    businessName: true,
    tagline: true,
    fssai: true,
    gst: true,
    dateTime: true,
    billNumber: true,
    billType: true,
    cashierName: true,
    customerName: true,
    phone: true,
    address: true,
    deliveryCharges: true,
    parcelCharges: true,
    subtotal: true,
    itemPrice: true,
    total: true,
    discount: true,
    note: true,
    tableNumber: true,
    footer: true,
    companyName: true,
    footerPhone: true,
};

export const readWebPrinterSettings = () => {
    try {
        const raw = localStorage.getItem(WEB_PRINTER_SETTINGS_KEY);
        if (!raw)         return { kitchen: "", cashier: "", dotsPerLine: { kitchen: 576, cashier: 576 }, printDarkness: 50, logoDarkness: 75, receiptOptions: defaultReceiptOptions, billTemplates: defaultBillTemplates, selectedBillTemplateId: "classic", selectedBillTemplateIds: { kitchen: "kitchen-compact", cashier: "classic" }, printCashierToKitchen: false, printMethod: "direct" };
        const parsed = JSON.parse(raw);
        return {
            kitchen: parsed?.kitchen || "",
            cashier: parsed?.cashier || "",
            dotsPerLine: {
                kitchen: normalizeDotsPerLine(parsed?.dotsPerLine?.kitchen),
                cashier: normalizeDotsPerLine(parsed?.dotsPerLine?.cashier),
            },
            printDarkness: normalizePrintDarkness(parsed?.printDarkness),
            logoDarkness: normalizePrintDarkness(parsed?.logoDarkness, 75),
            receiptOptions: { ...defaultReceiptOptions, ...(parsed?.receiptOptions || {}) },
            billTemplates: Array.isArray(parsed?.billTemplates) ? normalizeBillTemplates(parsed.billTemplates) : defaultBillTemplates,
            selectedBillTemplateId: parsed?.selectedBillTemplateId || "classic",
            selectedBillTemplateIds: parsed?.selectedBillTemplateIds || { kitchen: "kitchen-compact", cashier: "classic" },
            printCashierToKitchen: Boolean(parsed?.printCashierToKitchen),
            printMethod: parsed?.printMethod === "windows" ? "windows" : "direct",
        };
    } catch {
        return { kitchen: "", cashier: "", dotsPerLine: { kitchen: 576, cashier: 576 }, printDarkness: 50, logoDarkness: 75, receiptOptions: defaultReceiptOptions, billTemplates: defaultBillTemplates, selectedBillTemplateId: "classic", selectedBillTemplateIds: { kitchen: "kitchen-compact", cashier: "classic" }, printCashierToKitchen: false, printMethod: "direct" };
    }
};

export const saveWebPrinterSettings = (settings = {}) => {
    const next = {
        kitchen: settings?.kitchen || "",
        cashier: settings?.cashier || "",
        dotsPerLine: {
            kitchen: normalizeDotsPerLine(settings?.dotsPerLine?.kitchen),
            cashier: normalizeDotsPerLine(settings?.dotsPerLine?.cashier),
        },
        printDarkness: normalizePrintDarkness(settings?.printDarkness),
        logoDarkness: normalizePrintDarkness(settings?.logoDarkness, 75),
        receiptOptions: { ...defaultReceiptOptions, ...(settings?.receiptOptions || settings?.options || {}) },
        billTemplates: normalizeBillTemplates(settings?.billTemplates || defaultBillTemplates),
        selectedBillTemplateId: settings?.selectedBillTemplateId || "classic",
        selectedBillTemplateIds: settings?.selectedBillTemplateIds || { kitchen: "kitchen-compact", cashier: "classic" },
        printCashierToKitchen: Boolean(settings?.printCashierToKitchen),
        printMethod: settings?.printMethod === "windows" ? "windows" : "direct",
    };
    localStorage.setItem(WEB_PRINTER_SETTINGS_KEY, JSON.stringify(next));
    return next;
};

export const readWebSyncSettings = () => {
    try {
        const raw = localStorage.getItem(WEB_SYNC_SETTINGS_KEY);
        if (!raw) return { enabled: false, mode: "host", host: "", port: 4099 };
        const parsed = JSON.parse(raw);
        return {
            enabled: Boolean(parsed?.enabled),
            mode: parsed?.mode === "client" ? "client" : "host",
            host: String(parsed?.host || "").trim(),
            port: Number(parsed?.port || 4099),
        };
    } catch {
        return { enabled: false, mode: "host", host: "", port: 4099 };
    }
};

export const saveWebSyncSettings = (settings = {}) => {
    const next = {
        enabled: Boolean(settings?.enabled),
        mode: settings?.mode === "client" ? "client" : "host",
        host: String(settings?.host || "").trim(),
        port: Number(settings?.port || 4099),
    };
    localStorage.setItem(WEB_SYNC_SETTINGS_KEY, JSON.stringify(next));
    return next;
};

const getBusinessDate = (date = new Date()) => {
    const businessDate = new Date(date);
    if (businessDate.getHours() < BUSINESS_DAY_START_HOUR) businessDate.setDate(businessDate.getDate() - 1);
    return [businessDate.getFullYear(), businessDate.getMonth() + 1, businessDate.getDate()]
        .map((part) => String(part).padStart(2, "0"))
        .join("-");
};

const getNextDailySequenceNumber = (storageKey, sequenceName) => {
    const businessDate = getBusinessDate();
    let previousNumber = 0;
    try {
        const sequence = JSON.parse(localStorage.getItem(storageKey));
        if (sequence?.date === businessDate) {
            const storedNumber = Number(sequence.number);
            if (Number.isSafeInteger(storedNumber) && storedNumber >= 0) previousNumber = storedNumber;
        }
    } catch (error) {
        console.error(`Could not read ${sequenceName} sequence:`, error);
    }
    const nextNumber = previousNumber + 1;
    localStorage.setItem(storageKey, JSON.stringify({ date: businessDate, number: nextNumber }));
    return nextNumber;
};

export const getNextBillNumber = () => String(getNextDailySequenceNumber(BILL_SEQUENCE_STORAGE_KEY, "bill number")).padStart(3, "0");

export const getNextTokenNumber = () => String(getNextDailySequenceNumber(TOKEN_SEQUENCE_STORAGE_KEY, "token number"));

export const readOrders = () => {
    return readCachedOrders();
};

const readLegacyOrders = () => {
    if (typeof localStorage === "undefined") return [];
    const ordersById = new Map();
    for (const storageKey of [ORDERS_STORAGE_KEY, LEGACY_ORDERS_STORAGE_KEY]) {
        const serializedOrders = localStorage.getItem(storageKey);
        if (!serializedOrders) continue;
        const savedOrders = JSON.parse(serializedOrders);
        if (!Array.isArray(savedOrders)) throw new Error(`Saved orders in ${storageKey} are not a list.`);
        for (const order of savedOrders) {
            if (!order || typeof order !== "object" || order.id === undefined || order.id === null) {
                throw new Error(`Saved orders in ${storageKey} contain an invalid order.`);
            }
            const id = String(order.id);
            const existing = ordersById.get(id);
            const savedAt = Date.parse(order.updatedAt || order.createdAt || "");
            const existingAt = Date.parse(existing?.updatedAt || existing?.createdAt || "");
            if (!existing || (Number.isFinite(savedAt) && savedAt > existingAt)) ordersById.set(id, order);
        }
    }
    return [...ordersById.values()];
};

const migrateLegacyOrders = async (databaseOrders, saveOrders) => {
    if (typeof localStorage === "undefined") return databaseOrders;
    const legacyOrders = readLegacyOrders();
    if (!legacyOrders.length) return databaseOrders;

    const ordersById = new Map(databaseOrders.map((order) => [String(order.id), order]));
    for (const legacyOrder of legacyOrders) {
        const id = String(legacyOrder.id);
        const existing = ordersById.get(id);
        const legacyUpdatedAt = Date.parse(legacyOrder.updatedAt || legacyOrder.createdAt || "");
        const existingUpdatedAt = Date.parse(existing?.updatedAt || existing?.createdAt || "");
        if (!existing || (Number.isFinite(legacyUpdatedAt) && legacyUpdatedAt > existingUpdatedAt)) {
            ordersById.set(id, legacyOrder);
        }
    }
    const mergedOrders = [...ordersById.values()];
    let savedOrders = mergedOrders.length === databaseOrders.length
        && mergedOrders.every((order, index) => JSON.stringify(order) === JSON.stringify(databaseOrders[index]))
        ? databaseOrders
        : null;
    if (!savedOrders) {
        if (typeof saveOrders !== "function") throw new Error("SQLite cannot safely migrate the saved orders.");
        savedOrders = await saveOrders(mergedOrders);
    }
    if (!Array.isArray(savedOrders)) throw new Error("SQLite did not confirm the saved orders.");
    localStorage.removeItem(ORDERS_STORAGE_KEY);
    localStorage.removeItem(LEGACY_ORDERS_STORAGE_KEY);
    return savedOrders;
};

const reportOrderStorageError = (error) => {
    console.error("Could not save orders:", error);
    if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("tyep-orders-storage-error", {
            detail: { message: error instanceof Error ? error.message : String(error) },
        }));
    }
};

const persistOrdersToDb = (orders, deletedOrderIds = []) => {
    const ordersToSave = [...orders];
    const revisionAtQueue = getCachedOrdersRevision();
    const write = orderWriteChain.catch(() => {}).then(async () => {
        const settings = await getSyncSettings();
        if (settings?.mode === "client") {
            await pushOrdersToHost(ordersToSave, deletedOrderIds);
            return ordersToSave;
        }
        if (!window.tyepDesktop?.saveOrders) return ordersToSave;
        const savedOrders = await window.tyepDesktop.saveOrders(ordersToSave);
        if (!Array.isArray(savedOrders)) throw new Error("SQLite did not confirm the saved orders.");
        if (getCachedOrdersRevision() === revisionAtQueue) replaceCachedOrders(savedOrders);
        window.dispatchEvent(new Event("tyep-customers-updated"));
        if (settings?.mode === "host") await pushOrdersToHost(savedOrders);
        return savedOrders;
    });
    orderWriteChain = write;
    void write.catch(reportOrderStorageError);
    return write;
};

export const flushOrderWrites = () => orderWriteChain;

export const hydrateOrdersFromDb = async () => {
    if (!window.tyepDesktop?.getOrders) return readOrders();
    const settings = await getSyncSettings();
    if (settings?.mode === "client") return replaceCachedOrders([]);

    const databaseOrders = await window.tyepDesktop.getOrders();
    if (!Array.isArray(databaseOrders)) throw new Error("SQLite returned an invalid order list.");
    const orders = await migrateLegacyOrders(databaseOrders, window.tyepDesktop.saveOrders);
    return replaceCachedOrders(orders);
};

export const appendOrder = (order) => {
    const orders = [{ ...order, updatedAt: order.updatedAt || order.createdAt || new Date().toISOString() }, ...readOrders()];
    replaceCachedOrders(orders, { orderId: order.id });
    void persistOrdersToDb(orders);
    return order;
};

export const updateOrder = (orderId, changes) => {
    const orders = readOrders().map((order) => order.id === orderId
        ? { ...order, ...changes, updatedAt: new Date().toISOString() }
        : order);
    replaceCachedOrders(orders, { orderId });
    void persistOrdersToDb(orders);
    return orders.find((order) => order.id === orderId);
};

export const getUnprintedKotItems = (order) => {
    const printedItems = new Map((order.kotPrintedCart || []).map((item) => [String(item.id), item]));
    return (order.cart || []).flatMap((item) => {
        const printedItem = printedItems.get(String(item.id));
        if (!printedItem) return [item];

        const quantityAdded = Number(item.quantity || 0) - Number(printedItem.quantity || 0);
        const itemChanged = item.name !== printedItem.name
            || Number(item.price) !== Number(printedItem.price)
            || item.note !== printedItem.note;
        if (quantityAdded > 0) return [{ ...item, quantity: quantityAdded }];
        return quantityAdded === 0 && itemChanged ? [item] : [];
    });
};

export const recordKotPrint = (order, printedItems) => {
    const latestOrder = readOrders().find((candidate) => String(candidate.id) === String(order.id)) || order;
    const printedById = new Map((latestOrder.kotPrintedCart || []).map((item) => [String(item.id), item]));
    for (const printedItem of printedItems) {
        const currentItem = (latestOrder.cart || []).find((item) => String(item.id) === String(printedItem.id));
        if (currentItem) printedById.set(String(currentItem.id), currentItem);
    }

    const historyEntry = {
        printedAt: new Date().toISOString(),
        items: printedItems.map(({ id, name, quantity }) => ({ id, name, quantity })),
    };
    return updateOrder(order.id, {
        kotPrintedCart: [...printedById.values()],
        kotPrintHistory: [...(latestOrder.kotPrintHistory || []), historyEntry],
    });
};

export const completeOrderWithInventory = async (orderId) => {
    const order = readOrders().find((candidate) => String(candidate.id) === String(orderId));
    if (!order) return { ok: false, reason: "This order could not be found. Refresh and try again." };
    if (order.status === "completed") return { ok: true, alreadyCompleted: true, order };

    const catalog = await readCatalogAsync();
    if (catalog.inventoryEnabled === false) {
        return { ok: true, order: updateOrder(order.id, { status: "completed" }), inventoryDisabled: true };
    }

    const consumption = consumeIngredientsForOrder(catalog.ingredients || [], order);
    if (!consumption.ok) return consumption;

    if (JSON.stringify(consumption.ingredients) !== JSON.stringify(catalog.ingredients || [])) {
        await saveCatalog({ ...catalog, ingredients: consumption.ingredients });
    }

    const updatedOrder = updateOrder(order.id, {
        status: "completed",
        inventoryDeductedAt: new Date().toISOString(),
    });
    return { ok: true, order: updatedOrder };
};

export const removeOrder = (orderId) => {
    const orders = readOrders();
    const removedOrder = orders.find((order) => order.id === orderId);
    const remainingOrders = orders.filter((order) => order.id !== orderId);
    if (removedOrder?.orderType === "Table" && removedOrder.temporaryTable) {
        const tableName = removedOrder.orderDetails?.tableNumber;
        const isStillUsed = remainingOrders.some((order) => order.orderType === "Table" && order.orderDetails?.tableNumber === tableName);
        if (tableName && !isStillUsed) {
            const storedTables = localStorage.getItem("tyep-tables-v1");
            if (storedTables && localStorage.getItem("tyep-tables-initialized-v1")) {
                const permanentTables = JSON.parse(storedTables);
                localStorage.setItem("tyep-tables-v1", JSON.stringify(permanentTables.filter((table) => table !== tableName)));
                window.dispatchEvent(new Event("tyep-catalog-updated"));
            }
        }
    }
    replaceCachedOrders(remainingOrders);
    void persistOrdersToDb(remainingOrders, removedOrder ? [String(orderId)] : []);
};

export const resetOrderData = () => {
    const deletedOrderIds = readOrders().map((order) => String(order.id));
    localStorage.removeItem(ORDERS_STORAGE_KEY);
    localStorage.removeItem(LEGACY_ORDERS_STORAGE_KEY);
    localStorage.removeItem(BILL_SEQUENCE_STORAGE_KEY);
    localStorage.removeItem(TOKEN_SEQUENCE_STORAGE_KEY);
    replaceCachedOrders([]);
    void persistOrdersToDb([], deletedOrderIds);
};

export const resetBillSequence = () => {
    localStorage.removeItem(BILL_SEQUENCE_STORAGE_KEY);
    localStorage.removeItem(TOKEN_SEQUENCE_STORAGE_KEY);
    window.dispatchEvent(new Event("tyep-orders-updated"));
};

const escapeHtml = (value) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

export const renderReceiptHtml = (order, destination, configuredOptions = {}, previewOptions = {}) => {
    const template = configuredOptions?.fields ? configuredOptions : defaultBillTemplates[0];
    const paperWidth = template.paperWidth === 58 ? 58 : 80;
    const printableWidth = THERMAL_PRINTABLE_WIDTH_MM[paperWidth];
    if (destination === "kitchen" && order.kotAction === "cancel-items") {
        const removedItemsMarkup = (order.cart || []).map((item) => (
            `<li><strong>${Number(item.quantity || 1)} ×</strong> ${escapeHtml(item.name || "")}</li>`
        )).join("");
        const orderLocation = order.orderType === "Table"
            ? `Table: ${order.orderDetails?.tableNumber || order.tableNumber || "-"}`
            : order.orderDetails?.customerName || order.customerName || order.orderType || "Order";
        return `<!doctype html><html><head><meta charset="utf-8"><title>Items removed from order</title><style>
            @page { size: ${paperWidth}mm auto; margin: 0; }
            * { box-sizing: border-box; }
            html { width: ${paperWidth}mm; margin: 0; padding: 0; }
            body { width: ${printableWidth}mm; max-width: ${printableWidth}mm; margin: 0 auto; padding: 3mm; color: #000; font: 700 14px/1.2 Verdana, Arial, sans-serif; overflow-wrap: anywhere; }
            h1 { margin: 0 0 2mm; text-align: center; font-size: 18px; }
            p { margin: 1.5mm 0; }
            .divider { margin: 2mm 0; border-top: 1px dashed #000; }
            ul { margin: 2mm 0 0; padding: 0; list-style: none; }
            li { margin: 1.5mm 0; }
        </style></head><body><h1>ITEM REMOVED</h1><p>Bill No.: ${escapeHtml(order.orderNumber || "-")}</p><p>${escapeHtml(orderLocation)}</p><div class="divider"></div><ul>${removedItemsMarkup}</ul></body></html>`;
    }
    if (order.transferInfo) {
        const { fromTable, toTable } = order.transferInfo;
        return `<!doctype html><html><head><meta charset="utf-8"><style>
            @page { size: ${paperWidth}mm auto; margin: 0; }
            * { box-sizing: border-box; }
            html { width: ${paperWidth}mm; margin: 0; padding: 0; }
            body { width: ${printableWidth}mm; max-width: ${printableWidth}mm; margin: 0 auto; padding: 5mm; font: 700 14px Verdana, Arial, sans-serif; color: #000; text-align: center; }
            h1 { margin: 0 0 8px; font-size: 17px; }
            p { margin: 5px 0; overflow-wrap: anywhere; }
            .divider { border-top: 1px dashed #000; margin: 8px 0; }
        </style></head><body><h1>TABLE TRANSFER</h1><p>Bill: ${escapeHtml(order.orderNumber || "-")}</p><div class="divider"></div><p>FROM<br><strong>${escapeHtml(fromTable)}</strong></p><p>TO<br><strong>${escapeHtml(toTable)}</strong></p></body></html>`;
    }
    const options = { ...defaultReceiptOptions, ...(template.fields || configuredOptions) };
    const labels = { ...DEFAULT_FIELD_LABELS, ...(template.fieldLabels || {}) };
    const isKitchenPrint = destination === "kitchen";
    const isKotLayout = template.layout === "kot";
    const paymentStatusMarkup = isKitchenPrint
        ? `<div class="payment-status"><span>Payment Status</span><strong>${order.paymentStatus === "paid" ? "Paid" : "Due"}</strong></div>`
        : "";
    const title = isKotLayout ? "" : (template.titleText || (isKitchenPrint ? "Kitchen KOT" : ""));
    if (isKotLayout) {
        options.businessName = false;
    }
    const currentUser = getCurrentUser();
    const cashierName = currentUser?.name || order.cashier || "Captain";
    const deliveryCharge = order.orderType === "Table" ? 0 : Number(order.charges?.Delivery || order.deliveryCharge || 0);
    const parcelCharge = order.orderType === "Table" ? 0 : Number(order.charges?.Parcel || order.parcelCharge || 0);
    const discount = Number(order.discount || 0);
    const customerName = order.orderDetails?.customerName || order.customerName || "";
    const phone = String(order.orderDetails?.phone || order.phone || "").replace(/\D/g, "");
    const kotNumber = order.tokenNumber || order.orderNumber || "-";
    const address = order.orderDetails?.address || order.address || "";
    const tableNumber = order.orderDetails?.tableNumber || order.tableNumber || "";
    const createdAt = new Date(order.createdAt);
    const receiptDate = isKotLayout
        ? `${String(createdAt.getDate()).padStart(2, "0")}/${String(createdAt.getMonth() + 1).padStart(2, "0")}/${String(createdAt.getFullYear()).slice(-2)} ${String(createdAt.getHours()).padStart(2, "0")}:${String(createdAt.getMinutes()).padStart(2, "0")}`
        : createdAt.toLocaleString();
    const items = order.cart.map((item) => `
        <tr><td class="${isKotLayout ? "kot-item-name" : ""}">${escapeHtml(item.name).replaceAll("\n", "<br>")}${item.note ? `<small>${escapeHtml(item.note)}</small>` : ""}</td><td>${item.quantity}</td>${options.itemPrice ? `<td>₹${Math.round(getCartLineTotal(item))}</td>` : ""}</tr>
    `).join("");
    const logoSrc = template.logoDataUrl || new URL(`${import.meta.env.BASE_URL}Logo.png`, window.location.href).href;
    const footerLines = [
        template.footerText,
        template.fssaiText,
        template.footerPhone ? `Phone: ${template.footerPhone}` : "",
        template.gstNumber ? `GST: ${template.gstNumber}` : "",
    ].map((line) => String(line || "").trim()).filter(Boolean);
    const horizontalPaddingMm = Math.min(8, Math.max(0, Number(template.horizontalPaddingMm ?? 3)));
    if (template.layout === "lassi-shop") {
        const cashierFontFamilies = {
            verdana: "Verdana, Arial, sans-serif",
            monospace: "monospace",
            sans: "Arial, sans-serif",
            serif: "Georgia, serif",
        };
        const cashierFontFamily = cashierFontFamilies[template.fontFamily] || cashierFontFamilies.verdana;
        const cashierFontSize = Math.min(24, Math.max(10, Number(template.fontSize) || 14));
        const cashierTotalSize = Math.min(28, Math.max(12, Number(template.totalSize) || 17));
        const cashierScale = paperWidth === 58 ? 0.8 : 1;
        const cashierPageWidthMm = paperWidth === 58 ? 58 : 79;
        const printableWidthMm = paperWidth === 58 ? 48 : 72;
        const printerEdgeMarginMm = (cashierPageWidthMm - printableWidthMm) / 2;
        const cashierLeftPaddingMm = Math.max(
            printerEdgeMarginMm,
            Math.min(10, Math.max(0, Number(template.leftPaddingMm ?? template.horizontalPaddingMm ?? 4))),
        );
        const cashierRightPaddingMm = Math.max(
            printerEdgeMarginMm,
            Math.min(10, Math.max(0, Number(template.rightPaddingMm ?? template.horizontalPaddingMm ?? 4))),
        );
        const cashierTopPaddingMm = Math.min(10, Math.max(0, Number(template.topPaddingMm ?? 3)));
        const cashierBottomPaddingMm = Math.min(10, Math.max(0, Number(template.bottomPaddingMm ?? 8)));
        const cashierContentWidthMm = cashierPageWidthMm - cashierLeftPaddingMm - cashierRightPaddingMm;
        const cashierColumns = paperWidth === 58
            ? { item: 26, quantity: 12, price: 28, amount: 34 }
            : { item: 34, quantity: 12, price: 26, amount: 28 };
        const orderItems = Array.isArray(order.cart) ? order.cart : [];
        const totalQuantity = orderItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        const itemSubtotal = orderItems.reduce((sum, item) => sum + getCartLineTotal(item), 0);
        const subtotal = Number(order.subtotal ?? itemSubtotal);
        const receiptDateTime = Number.isNaN(createdAt.getTime())
            ? ""
            : `${String(createdAt.getDate()).padStart(2, "0")}/${String(createdAt.getMonth() + 1).padStart(2, "0")}/${String(createdAt.getFullYear()).slice(-2)} ${String(createdAt.getHours()).padStart(2, "0")}:${String(createdAt.getMinutes()).padStart(2, "0")}`;
        const receiptType = order.orderType === "Table"
            ? (options.tableNumber && tableNumber ? `Table: ${tableNumber}` : "Dine In")
            : order.orderType === "Parcel" || order.orderType === "Takeaway"
                ? "Parcel/Take Away"
                : order.orderType || "Delivery";
        const itemRows = orderItems.map((item) => {
            const quantity = Number(item.quantity || 0);
            const price = Number(item.price || 0);
            return `<tr><td class="item-name">${escapeHtml(item.name || "")}${item.note && options.note ? `<small>${escapeHtml(item.note)}</small>` : ""}</td><td class="numeric">${quantity}</td>${options.itemPrice ? `<td class="numeric">${price.toFixed(2)}</td>` : ""}<td class="numeric">${getCartLineTotal(item).toFixed(2)}</td></tr>`;
        }).join("");
        const logoMarkup = options.logo
            ? `<div class="logo"><img src="${escapeHtml(logoSrc)}" alt="Lassi Shop logo"></div>`
            : "";
        const businessNameMarkup = options.businessName && String(template.businessName || "").trim()
            ? `<div class="business-name">${escapeHtml(template.businessName.trim())}</div>`
            : "";
        const taglineText = String(template.tagline || "").trim();
        const taglineIsQuoted = (taglineText.startsWith('"') && taglineText.endsWith('"'))
            || (taglineText.startsWith("“") && taglineText.endsWith("”"));
        const taglineMarkup = options.tagline && taglineText
            ? `<div class="tagline">${escapeHtml(taglineIsQuoted ? taglineText : `"${taglineText}"`)}</div>`
            : "";
        const businessDetailsMarkup = [
            options.fssai && template.fssaiNumber ? `<div class="header-detail">FSSAI: ${escapeHtml(template.fssaiNumber)}</div>` : "",
            options.gst && template.gstNumber ? `<div class="header-detail">GST: ${escapeHtml(template.gstNumber)}</div>` : "",
        ].filter(Boolean).join("");
        const hasCustomerData = (options.customerName && customerName)
            || (options.phone && phone)
            || (options.address && address);
        const nameAndPhone = [
            options.customerName ? `Name:${customerName ? ` ${escapeHtml(customerName)}` : ""}` : "",
            options.phone && phone ? `(M: ${escapeHtml(phone)})` : "",
        ].filter(Boolean).join(" ");
        const customerMarkup = hasCustomerData
            ? `<div class="customer-block">${nameAndPhone ? `<div>${nameAndPhone}</div>` : ""}${options.address && address ? `<div>Adr: ${escapeHtml(address)}</div>` : ""}</div>`
            : "";
        const metaLeftLines = [
            options.dateTime && receiptDateTime ? `<div class="meta-date">Date: ${escapeHtml(receiptDateTime)}</div>` : "",
            options.cashierName && cashierName ? `<div>Cashier: ${escapeHtml(cashierName)}</div>` : "",
        ].filter(Boolean).join("");
        const metaRightLines = [
            options.billType ? `<div class="meta-type">${escapeHtml(receiptType)}</div>` : "",
            options.billNumber ? `<div>Bill No.: ${escapeHtml(order.orderNumber || "-")}</div>` : "",
        ].filter(Boolean).join("");
        const metaMarkup = metaLeftLines || metaRightLines
            ? `<div class="meta-block"><div>${metaLeftLines}</div><div class="meta-right">${metaRightLines}</div></div>`
            : "";
        const deliveryMarkup = options.deliveryCharges && deliveryCharge > 0
            ? `<div class="total-row"><span>Delivery Charge</span><span>${deliveryCharge.toFixed(2)}</span></div>`
            : "";
        const parcelMarkup = options.parcelCharges && parcelCharge > 0
            ? `<div class="total-row"><span>Parcel Charge</span><span>${parcelCharge.toFixed(2)}</span></div>`
            : "";
        const discountMarkup = options.discount && discount > 0
            ? `<div class="total-row"><span>Discount</span><span>-${discount.toFixed(2)}</span></div>`
            : "";
        const totalsMarkup = options.subtotal || deliveryMarkup || parcelMarkup || discountMarkup || options.total
            ? `<div class="totals">${options.subtotal ? `<div class="subtotal-row"><span>Total Qty: ${totalQuantity}</span><span>Sub Total</span><strong>${subtotal.toFixed(2)}</strong></div>` : ""}${deliveryMarkup}${parcelMarkup}${discountMarkup}${options.total ? `<div class="grand-total"><span>Grand Total</span><strong>₹${Number(order.total || 0).toFixed(2)}</strong></div>` : ""}</div>`
            : "";
        const cashierFooterLines = [
            options.footer && template.footerText ? template.footerText : "",
            options.companyName && template.companyName ? template.companyName : "",
            options.footerPhone && template.footerPhone ? template.footerPhone : "",
        ].map((line) => String(line || "").trim()).filter(Boolean);
        const footerMarkup = cashierFooterLines.length > 0
            ? `<footer>${cashierFooterLines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}</footer>`
            : "";
        const priceColumnMarkup = options.itemPrice
            ? `<col style="width:${cashierColumns.price}%">`
            : "";
        const priceHeaderMarkup = options.itemPrice
            ? `<th class="numeric">Price</th>`
            : "";

        return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light"><title>Cashier Bill ${escapeHtml(order.orderNumber || "")}</title><style>
            @page { size: ${cashierPageWidthMm}mm auto; margin: 0; }
            * { box-sizing: border-box; }
            html { width: ${cashierPageWidthMm}mm; max-width: ${cashierPageWidthMm}mm; margin: 0; padding: 0; color-scheme: light; }
            body { position: relative; width: ${cashierContentWidthMm}mm; max-width: ${cashierContentWidthMm}mm; margin: 0 ${cashierRightPaddingMm}mm 0 ${cashierLeftPaddingMm}mm; padding: ${cashierTopPaddingMm}mm 0 ${cashierBottomPaddingMm}mm; color: #000; background: #fff; font: 400 ${cashierFontSize * cashierScale}px/1.2 ${cashierFontFamily}; overflow-wrap: anywhere; }
            .logo { display: flex; justify-content: center; align-items: center; margin: 0 auto 1mm; }
            .logo img { display: block; width: 90%; max-width: 90%; max-height: ${30 * cashierScale}mm; object-fit: contain; }
            .business-name { margin: 0.5mm 0; text-align: center; font-size: ${(Number(template.businessNameSize) || 19) * cashierScale}px; font-weight: 700; }
            .tagline { margin: 0 0 1mm; text-align: center; font-weight: 400; }
            .header-detail { margin: 0.5mm 0; text-align: center; font-size: ${9 * cashierScale}px; font-weight: 400; }
            .divider { height: 0; margin: 1.2mm 0; border: 0; border-top: 1px solid #000; }
            .customer-block { padding: 1mm 0; border-bottom: 1px solid #000; }
            .customer-block div { margin: 0.5mm 0; }
            .meta-block { display: grid; grid-template-columns: minmax(0, ${paperWidth === 58 ? "1.3fr" : "1.15fr"}) minmax(0, ${paperWidth === 58 ? "0.7fr" : "0.85fr"}); gap: 1mm; padding: 1mm 0; font-size: ${paperWidth === 58 ? 9 : 11}px; }
            .meta-date { white-space: nowrap; }
            .meta-right > div { white-space: normal; }
            .meta-right { text-align: right; }
            .meta-type { font-weight: 700; }
            .items { width: 100%; border-collapse: collapse; table-layout: fixed; }
            .items th, .items td { min-width: 0; padding: 0.8mm 0; text-align: left; vertical-align: top; }
            .items th { border-bottom: 1px solid #000; white-space: nowrap; }
            .items .item-name { overflow-wrap: anywhere; }
            .items .numeric { text-align: right; white-space: nowrap; font-size: ${cashierFontSize * cashierScale * 0.9}px; }
            .items small { display: block; margin-top: 0.5mm; font-size: ${9 * cashierScale}px; font-weight: 400; }
            .totals { padding-top: 0.3mm; }
            .subtotal-row { display: grid; grid-template-columns: minmax(0, 1fr) auto ${cashierColumns.amount}%; gap: ${paperWidth === 58 ? "0" : "1mm"}; align-items: baseline; padding: 0.7mm 0; }
            .subtotal-row strong, .total-row span:last-child { text-align: right; }
            .total-row { display: grid; grid-template-columns: minmax(0, 1fr) ${cashierColumns.amount}%; gap: 1mm; padding: 0.7mm 0; }
            .grand-total { display: flex; justify-content: space-between; gap: 2mm; border-top: 1px solid #000; border-bottom: 1px solid #000; margin-top: 1mm; padding: 1.5mm 0; font-size: ${cashierTotalSize * cashierScale}px; font-weight: 700; }
            footer { margin-top: 2mm; text-align: center; font-size: ${9 * cashierScale}px; line-height: 1.3; font-weight: 400; }
            .bottom-feed { height: ${cashierFontSize * cashierScale * 1.2 * 3}px; }
            ${previewOptions.showSafeArea ? `.safe-area-preview::after { content: ""; position: absolute; z-index: 5; top: ${cashierTopPaddingMm}mm; right: 0; bottom: ${cashierBottomPaddingMm}mm; left: 0; border: 0.25mm dashed #d33; pointer-events: none; }` : ""}
        </style></head><body class="${previewOptions.showSafeArea ? "safe-area-preview" : ""}">${logoMarkup}${businessNameMarkup}${taglineMarkup}${businessDetailsMarkup}<hr class="divider">${customerMarkup}${metaMarkup}<hr class="divider">${options.items ? `<table class="items"><colgroup><col style="width:${options.itemPrice ? cashierColumns.item : cashierColumns.item + cashierColumns.price}%"><col style="width:${cashierColumns.quantity}%">${priceColumnMarkup}<col style="width:${cashierColumns.amount}%"></colgroup><thead><tr><th>Item</th><th class="numeric">Qty.</th>${priceHeaderMarkup}<th class="numeric">Amount</th></tr></thead><tbody>${itemRows}</tbody></table>` : ""}<hr class="divider">${totalsMarkup}${footerMarkup}<div class="bottom-feed" aria-hidden="true"></div></body></html>`;
    }
    const fieldMarkup = {
        items: `<table><thead><tr><th>${escapeHtml(labels.item)}</th><th>${escapeHtml(labels.quantity)}</th>${options.itemPrice ? `<th>${escapeHtml(labels.itemPrice)}</th>` : ""}</tr></thead><tbody>${items}</tbody></table>`,
        businessName: isKotLayout ? `<div class="kot-meta-row"><span>${escapeHtml(labels.businessName)}:</span><strong>${escapeHtml(template.businessName || "Lassi Shop")}</strong></div>` : "",
        billNumber: isKotLayout
            ? `<div class="kot-centered kot-emphasis">${escapeHtml(labels.billNumber)} ${escapeHtml(isKitchenPrint ? kotNumber : order.orderNumber || "-")}</div>`
            : `<div class="meta-row"><span>${escapeHtml(labels.billNumber)}</span><strong>${escapeHtml(isKitchenPrint ? kotNumber : order.orderNumber || "-")}</strong></div>`,
        billType: isKotLayout
            ? `<div class="kot-centered kot-emphasis">${escapeHtml(order.orderType === "Table" ? "Dine In" : order.orderType === "Parcel" || order.orderType === "Takeaway" ? "Parcel/Take Away" : order.orderType || "Walk-in")}</div>`
            : `<div class="meta-row"><span>${escapeHtml(labels.billType)}</span><strong>${escapeHtml(order.orderType || "Walk-in")}</strong></div>`,
        tableNumber: tableNumber ? (isKotLayout
            ? `<div class="kot-meta-row"><span>${escapeHtml(labels.tableNumber)}:</span><strong>${escapeHtml(tableNumber)}</strong></div>`
            : `<div class="meta-row"><span>${escapeHtml(labels.tableNumber)}</span><strong>${escapeHtml(tableNumber)}</strong></div>`) : "",
        customerName: customerName ? (isKotLayout
            ? `<div class="kot-meta-row"><span>${escapeHtml(labels.customerName)} :</span><strong>${escapeHtml(customerName)}</strong></div>`
            : `<div class="meta-row"><span>${escapeHtml(labels.customerName)}</span><strong>${escapeHtml(customerName)}</strong></div>`) : "",
        phone: phone ? `<div class="meta-row"><span>${escapeHtml(labels.phone)}</span><strong>${escapeHtml(phone)}</strong></div>` : "",
        address: address ? `<div class="meta-row"><span>${escapeHtml(labels.address)}</span><strong>${escapeHtml(address)}</strong></div>` : "",
        cashierName: `<div class="meta-row"><span>${escapeHtml(labels.cashierName)}</span><strong>${escapeHtml(cashierName)}</strong></div>`,
        dateTime: isKotLayout
            ? `<div class="kot-centered">${receiptDate}</div>`
            : `<div class="meta-row"><span>${escapeHtml(labels.dateTime)}</span><strong>${receiptDate}</strong></div>`,
        subtotal: `<p class="row"><span>${escapeHtml(labels.subtotal)}</span><span>₹${Math.round(order.subtotal || order.total || 0)}</span></p>`,
        deliveryCharges: deliveryCharge > 0 ? `<p class="row"><span>${escapeHtml(labels.deliveryCharges)}</span><span>₹${Math.round(deliveryCharge)}</span></p>` : "",
        parcelCharges: parcelCharge > 0 ? `<p class="row"><span>${escapeHtml(labels.parcelCharges)}</span><span>₹${Math.round(parcelCharge)}</span></p>` : "",
        discount: discount > 0 ? `<p class="row"><span>${escapeHtml(labels.discount)}</span><span>-₹${Math.round(discount)}</span></p>` : "",
        note: order.orderNote ? `<p class="${isKotLayout ? "kot-notes" : "note"}">${escapeHtml(labels.note)}: ${escapeHtml(order.orderNote)}</p>` : "",
        total: `<p class="total">${escapeHtml(labels.total)}: ₹${Math.round(order.total)}</p>`,
        footer: `<p class="footer">${footerLines.map(escapeHtml).join("<br>")}</p>`,
    };
    (template.dividers || []).forEach((divider) => {
        fieldMarkup[`divider:${divider.id}`] = `<div class="divider">${escapeHtml(divider.label || "")}</div>`;
    });
    const customElements = template.layout === "custom"
        ? (template.customElements || []).map((element) => {
            const alignment = ["left", "center", "right"].includes(element.alignment) ? element.alignment : "left";
            const width = Math.min(100, Math.max(25, Number(element.width) || 100));
            const fontSize = Math.min(32, Math.max(9, Number(element.fontSize) || 14));
            const marginLeft = alignment === "right" || alignment === "center" ? "auto" : "0";
            const marginRight = alignment === "left" || alignment === "center" ? "auto" : "0";
            const style = `width:${width}%;margin-left:${marginLeft};margin-right:${marginRight};text-align:${alignment};font-size:${fontSize}px;font-weight:${element.bold === false ? 400 : 700}`;
            let content = "";
            if (element.type === "text") {
                content = `<div class="custom-text">${escapeHtml(element.text || "")}</div>`;
            } else if (element.type === "divider") {
                content = `<div class="divider">${escapeHtml(element.text || "")}</div>`;
            } else if (element.type === "logo") {
                content = template.logoDataUrl
                    ? `<img class="custom-logo" src="${escapeHtml(template.logoDataUrl)}" alt="Logo" />`
                    : `<div class="custom-placeholder">Upload a logo above</div>`;
            } else if (element.type === "field") {
                content = element.field === "logo"
                    ? (template.logoDataUrl ? `<img class="custom-logo" src="${escapeHtml(template.logoDataUrl)}" alt="Logo" />` : `<div class="custom-placeholder">Upload a logo above</div>`)
                    : element.field === "businessName"
                        ? `<div>${escapeHtml(template.businessName || "Business name")}</div>`
                        : (fieldMarkup[element.field] || "");
            }
            return content ? `<div class="custom-element" style="${style}">${content}</div>` : "";
        }).join("")
        : "";
    const fieldOrder = template.fieldOrder || Object.keys(fieldMarkup);
    const orderedFields = fieldOrder.filter((field) => (field.startsWith("divider:") || (field === "businessName" && isKotLayout) || options[field]) && fieldMarkup[field]);
    const bodyMarkup = orderedFields.map((field) => fieldMarkup[field]).join("");

    const alignment = template.alignment || "center";
    const kotBottomFeedLines = isKotLayout ? Math.min(20, Math.max(0, Number(template.kotBottomFeedLines ?? 0))) : 0;
    const fontFamilies = {
        verdana: '"Verdana", Arial, sans-serif',
        monospace: "monospace",
        sans: "Arial, sans-serif",
        serif: "Georgia, serif",
    };
    const fontFamily = fontFamilies[template.fontFamily] || fontFamilies.verdana;
    const fontSize = Math.min(24, Math.max(10, Number(template.fontSize) || 14));
    const contentPadding = Math.min(16, Math.max(0, Number(template.contentPadding ?? 8)));
    const lineHeight = Math.min(2, Math.max(1, Number(template.lineHeight) || 1.35));
    const dividerStyle = ["dotted", "dashed", "solid", "double", "none"].includes(template.dividerStyle) ? template.dividerStyle : "dashed";
    const rowSpacing = Math.min(12, Math.max(0, Number(template.rowSpacing ?? 4)));
    const cellPadding = Math.min(8, Math.max(0, Number(template.cellPadding ?? 4)));
    const itemNameWidth = Math.min(70, Math.max(30, Number(template.itemNameWidth) || 54));
    const quantityWidth = Math.min(30, Math.max(10, Number(template.quantityWidth) || 16));
    const amountWidth = 100 - itemNameWidth - quantityWidth;
    const businessNameSize = Math.min(32, Math.max(12, Number(template.businessNameSize) || 19));
    const totalSize = Math.min(28, Math.max(12, Number(template.totalSize) || 17));
    const titleSize = Math.min(28, Math.max(10, Number(template.titleSize) || 16));
    return `<!doctype html><html><head><meta name="color-scheme" content="light"><title>${title || "Receipt"}</title><style>
        @page { size: ${paperWidth}mm auto; margin: 0; }
        html { width: ${paperWidth}mm; max-width: ${paperWidth}mm; margin: 0; padding: 0; color-scheme: light; }
        * { box-sizing: border-box; }
        body { width: ${printableWidth}mm; max-width: ${printableWidth}mm; margin: 0 auto; padding: 0; color: #000; background: #fff; }
        body {
          font: 700 ${fontSize}px/${lineHeight} ${fontFamily};
          color: #000000;
          padding: ${contentPadding}px ${isKotLayout ? `${horizontalPaddingMm}mm` : "3mm"} ${isKotLayout ? `calc(${contentPadding}px + ${kotBottomFeedLines * fontSize * lineHeight}px)` : `${contentPadding}px`} ${isKotLayout ? `${horizontalPaddingMm}mm` : "3mm"};
          box-sizing: border-box;
          word-break: break-word;
          overflow-wrap: anywhere;
          min-width: 0;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .header { display: flex; flex-direction: column; align-items: ${alignment === "left" ? "flex-start" : alignment === "right" ? "flex-end" : "center"}; justify-content: ${alignment === "left" ? "flex-start" : alignment === "right" ? "flex-end" : "center"}; gap: 4px; margin-bottom: 8px; }
        .logo-box { width: 100%; max-height: 100px; display: flex; align-items: center; justify-content: center; }
        .logo-box img { display: block; max-width: 100%; max-height: 100px; object-fit: contain; }
        .brand { min-width: 0; max-width: 100%; font-size: ${businessNameSize}px; font-weight: 700; text-align: ${alignment}; color: #000; overflow-wrap: anywhere; }
        .kot-item-name { font-weight: 700; }
        .kot-centered { justify-content: center; text-align: center; }
        .kot-centered span, .kot-centered strong { flex: initial; }
        .kot-emphasis { font-weight: 700; }
        .kot-layout { font-family: ${fontFamily}; font-size: ${fontSize}px; }
        .kot-layout .meta-box { margin: 0; }
        .kot-layout .kot-centered { margin: 2px 0; text-align: center; font-weight: 700; }
        .kot-layout .kot-centered:first-child { font-weight: 400; }
        .kot-layout .kot-meta-row { display: flex; flex-wrap: wrap; gap: 0 5px; margin: 2px 0; font-weight: 400; }
        .kot-layout .kot-meta-row span { flex: 0 0 auto; }
        .kot-layout .kot-meta-row strong { min-width: 0; font-weight: 400; overflow-wrap: anywhere; }
        .kot-layout .divider { display: block; height: 0; margin: 4px 0; border-top: 1px dotted #000; font-size: 0; }
        .kot-layout table { margin: 0; font-size: ${fontSize}px; }
        .kot-layout th, .kot-layout td { padding: 1px 0; border: 0; }
        .kot-layout th:first-child, .kot-layout td:first-child { width: calc(100% - 4em); }
        .kot-layout th:last-child, .kot-layout td:last-child { width: 4em; text-align: right; white-space: nowrap; }
        .kot-layout th { font-weight: 400; }
        .kot-layout td.kot-item-name { font-weight: 700; white-space: pre-line; }
        .kot-layout .kot-notes { margin: 4px 0 0; font-weight: 700; overflow-wrap: anywhere; }
        .kot-notes { margin: 4px 0; font-weight: 700; }
        .header-line { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 6px 0; margin: 6px 0; }
        h1 { max-width: 100%; text-align: ${alignment}; font-size: ${titleSize}px; margin: 0; color: #000; overflow-wrap: anywhere; }
        p { margin: 4px 0; color: #000; }
        .row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 8px; min-width: 0; font-size: ${fontSize}px; color: #000; font-weight: 700; margin: ${rowSpacing}px 0; }
        .meta-box { margin: ${rowSpacing}px 0; }
        .payment-status { display: flex; justify-content: space-between; gap: 8px; border-top: 1px dashed #000; margin-top: 8px; padding-top: 6px; color: #000; }
        .meta-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 2px 8px; min-width: 0; margin: ${rowSpacing}px 0; font-size: ${fontSize}px; color: #000; }
        .meta-row span { color: #000; min-width: 0; max-width: 100%; font-weight: 700; overflow-wrap: anywhere; }
        .meta-row strong { text-align: right; flex: 1 1 auto; min-width: 0; max-width: 100%; font-weight: 700; word-break: break-word; overflow-wrap: anywhere; color: #000; }
        table { border-collapse: collapse; width: 100%; margin-top: ${rowSpacing}px; table-layout: fixed; font-size: ${Math.max(fontSize - 1, 9)}px; color: #000; }
        th, td { min-width: 0; padding: ${cellPadding}px 0; text-align: left; border-bottom: 1px ${dividerStyle} #000; vertical-align: top; color: #000; font-weight: 700; overflow-wrap: anywhere; }
        th:nth-child(1), td:nth-child(1) { width: ${itemNameWidth}%; overflow-wrap: anywhere; }
        th:nth-child(2), td:nth-child(2) { width: ${quantityWidth}%; text-align: center; }
        th:nth-child(3), td:nth-child(3) { width: ${amountWidth}%; text-align: right; }
        small { display: block; margin-top: 2px; color: #000; font-size: 10.5px; line-height: 1.3; font-weight: 700; }
        .total { font-weight: ${template.boldTotal === false ? 400 : 700}; text-align: right; margin-top: 12px; font-size: ${totalSize}px; color: #000; }
        .note { max-width: 100%; margin-top: 12px; border-top: 1px dashed #000; padding-top: 8px; font-size: ${Math.max(fontSize - 1, 10)}px; color: #000; font-weight: 700; overflow-wrap: anywhere; }
        .divider { display: flex; align-items: center; gap: 6px; max-width: 100%; margin: 10px 0; color: #000; font-size: ${Math.max(fontSize - 2, 10)}px; text-align: center; font-weight: 700; overflow-wrap: anywhere; }
        .divider::before, .divider::after { content: ""; flex: 1; border-top: 1px ${dividerStyle} #000; }
        .footer { max-width: 100%; text-align: center; margin-top: 12px; font-size: ${Math.max(fontSize - 2, 10)}px; color: #000; font-weight: 700; overflow-wrap: anywhere; }
        .custom-element { min-width: 0; max-width: 100%; margin-top: ${rowSpacing}px; overflow-wrap: anywhere; }
        .custom-element table { width: 100%; }
        .custom-text { white-space: pre-wrap; }
        .custom-logo { display: block; max-width: 100%; max-height: 30mm; margin: 0 auto; object-fit: contain; }
        .custom-placeholder { color: #777; font-size: 10px; font-weight: 400; }
        @media print { body { margin: 0 auto; } }
    </style></head><body class="${isKotLayout ? "kot-layout" : ""}">${template.layout === "custom" ? customElements : `${options.logo || (!isKotLayout && options.businessName) ? `<div class="header">${options.logo ? `<div class="logo-box"><img src="${escapeHtml(logoSrc)}" alt="Logo" /></div>` : ""}${!isKotLayout && options.businessName ? `<div class="brand">${escapeHtml(template.headerPhoneNumber || template.businessName || "Lassi Shop")}</div>` : ""}</div>` : ""}${!isKotLayout && template.headerText ? `<p class="footer">${escapeHtml(template.headerText)}</p>` : ""}${title ? `<div class="header-line"><h1>${title}</h1></div>` : ""}<div class="meta-box">${bodyMarkup}</div>`}${paymentStatusMarkup}</body></html>`;
};

export const renderPrintableAreaCheckHtml = (paperWidth = 80) => {
    const rollWidth = Number(paperWidth) === 58 ? 58 : 80;
    const pageWidthMm = rollWidth === 80 ? 79 : 58;
    const rulerTicks = Array.from({ length: Math.floor(pageWidthMm / 5) + 1 }, (_, index) => {
        const position = index * 5;
        const major = position % 10 === 0;
        const length = major ? 8 : 5;
        return `<line x1="${position}" y1="0" x2="${position}" y2="${length}" /><line x1="${position}" y1="30" x2="${position}" y2="${30 - length}" />`;
    }).join("");
    const rulerLabels = Array.from({ length: Math.floor(pageWidthMm / 10) + 1 }, (_, index) => {
        const position = index * 10;
        return `<text x="${position}" y="17" text-anchor="middle">${position}mm</text>`;
    }).join("");
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light"><title>Printer printable area check</title><style>
        @page { size: ${pageWidthMm}mm 45mm; margin: 0; }
        * { box-sizing: border-box; }
        html, body { width: ${pageWidthMm}mm; margin: 0; padding: 0; color: #000; background: #fff; color-scheme: light; font: 9px Arial, sans-serif; }
        svg { display: block; width: ${pageWidthMm}mm; height: 30mm; overflow: visible; }
        svg line, svg rect { fill: none; stroke: #000; stroke-width: 0.2; vector-effect: non-scaling-stroke; }
        svg text { fill: #000; stroke: none; font: 2.5px Arial, sans-serif; }
        p { margin: 1mm 0 0; text-align: center; }
        .feed { height: 12mm; }
    </style></head><body><svg viewBox="0 0 ${pageWidthMm} 30" xmlns="http://www.w3.org/2000/svg"><rect x="0.2" y="0.2" width="${pageWidthMm - 0.4}" height="29.6" />${rulerTicks}${rulerLabels}</svg><p>${pageWidthMm}mm page · marks every 5mm · print at 100%</p><div class="feed"></div></body></html>`;
};

const printSingleOrder = async (order, destination, selectedTemplate, templateDestination = destination, htmlOverride = "") => {
    const html = htmlOverride || renderReceiptHtml(order, templateDestination, selectedTemplate || defaultBillTemplates[0]);
    if (window.tyepDesktop) {
        await window.tyepDesktop.printOrder({
            html,
            order,
            destination,
            templateDestination,
            paperWidth: selectedTemplate?.paperWidth === 58 ? 58 : 80,
        });
        return true;
    }

    const printWindow = window.open("", "_blank", "width=420,height=720");
    if (!printWindow) return false;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onafterprint = () => printWindow.close();
    void (async () => {
        if (printWindow.document.fonts?.ready) await printWindow.document.fonts.ready;
        await Promise.all([...printWindow.document.images].map((image) => (
            typeof image.decode === "function"
                ? image.decode().catch(() => undefined)
                : new Promise((resolve) => {
                    if (image.complete) resolve();
                    else {
                        image.onload = resolve;
                        image.onerror = resolve;
                    }
                })
        )));
        printWindow.print();
    })();
    return true;
};

export const printOrder = async (order, destination, { includeKitchenCopy = true, templateDestination, htmlOverride } = {}) => {
    let settings = null;
    let templates = defaultBillTemplates;
    if (window.tyepDesktop && window.tyepDesktop.getPrinterSettings) {
        try {
            settings = await window.tyepDesktop.getPrinterSettings();
            templates = settings?.billTemplates || defaultBillTemplates;
        } catch {
            settings = null;
        }
    } else {
        settings = readWebPrinterSettings();
        templates = settings?.billTemplates || readLocalBillTemplates();
    }

    const destinations = includeKitchenCopy && destination === "cashier" && settings?.printCashierToKitchen
        ? ["cashier", "kitchen"]
        : [destination];
    try {
        for (const printDestination of destinations) {
            const layoutDestination = templateDestination || printDestination;
            const selectedId = settings?.selectedBillTemplateIds?.[layoutDestination]
                || settings?.selectedBillTemplateId;
            const selectedTemplate = templates.find((template) => template.id === selectedId) || templates[0];
            await printSingleOrder(order, printDestination, selectedTemplate, layoutDestination, htmlOverride);
        }
        return true;
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const isPrinterUnavailable = /\boffline\b|\bbusy\b|could not connect|connection refused|timed out|not responding/i.test(errorMessage);
        notifyUser(
            isPrinterUnavailable
                ? `Printer offline or not responding. Check its power and connection. ${errorMessage}`
                : errorMessage,
            { kind: isPrinterUnavailable ? "warning" : "error" },
        );
        return false;
    }
};

export const printTableTransfer = (order, fromTable, toTable) => printOrder({
    ...order,
    transferInfo: { fromTable, toTable },
    cart: [],
    orderType: "Table",
}, "kitchen");

export const isDesktop = () => Boolean(window.tyepDesktop);