export const BILL_TEMPLATES_STORAGE_KEY = "tyep-bill-templates-v1";

export const BILL_FIELD_DEFINITIONS = [
    { key: "logo", label: "Logo" },
    { key: "businessName", label: "Business name" },
    { key: "tagline", label: "Tagline" },
    { key: "fssai", label: "FSSAI number" },
    { key: "gst", label: "GST number" },
    { key: "items", label: "Items table" },
    { key: "itemPrice", label: "Item prices" },
    { key: "dateTime", label: "Date and time" },
    { key: "billNumber", label: "Bill number" },
    { key: "billType", label: "Bill type" },
    { key: "cashierName", label: "Cashier name" },
    { key: "customerName", label: "Customer name" },
    { key: "phone", label: "Phone number" },
    { key: "address", label: "Address" },
    { key: "tableNumber", label: "Table number" },
    { key: "deliveryCharges", label: "Delivery charge" },
    { key: "parcelCharges", label: "Parcel charge" },
    { key: "subtotal", label: "Subtotal" },
    { key: "total", label: "Total" },
    { key: "discount", label: "Discount" },
    { key: "note", label: "Order note" },
    { key: "footer", label: "Footer" },
    { key: "companyName", label: "Footer company name" },
    { key: "footerPhone", label: "Footer phone number" },
];

export const DEFAULT_FIELD_LABELS = {
    billNumber: "Bill no",
    billType: "Type",
    businessName: "Business name",
    dateTime: "Date",
    cashierName: "Captain",
    customerName: "Customer",
    phone: "Phone",
    address: "Address",
    tableNumber: "Table",
    subtotal: "Subtotal",
    deliveryCharges: "Delivery",
    parcelCharges: "Parcel",
    discount: "Discount",
    total: "Total",
    note: "Note",
    item: "Item",
    quantity: "Qty",
    itemPrice: "Amount",
};

const allFields = BILL_FIELD_DEFINITIONS.reduce((fields, field) => ({ ...fields, [field.key]: true }), {});
const defaultFieldOrder = BILL_FIELD_DEFINITIONS.map((field) => field.key);
const customElementTypes = new Set(["field", "text", "divider", "logo"]);
const clampPaddingMm = (value, fallback) => {
    const number = Number(value);
    if (Number.isFinite(number)) return Math.min(10, Math.max(0, number));
    const safeFallback = Number(fallback);
    return Math.min(10, Math.max(0, Number.isFinite(safeFallback) ? safeFallback : 0));
};

const normalizeLegacyFssaiNumber = (value) => {
    const text = String(value || "").trim();
    if (!text || /^f(?:a)?ssai\s*:?\s*$/i.test(text)) return "";
    return text.replace(/^f(?:a)?ssai\s*:?\s*/i, "").trim();
};

const normalizeCustomElements = (elements = []) => (Array.isArray(elements) ? elements : [])
    .slice(0, 100)
    .filter((element) => element && typeof element === "object" && customElementTypes.has(element.type))
    .map((element, index) => ({
        id: typeof element.id === "string" && element.id ? element.id : `custom-element-${index}`,
        type: element.type,
        ...(element.type === "field"
            ? { field: BILL_FIELD_DEFINITIONS.some(({ key }) => key === element.field) ? element.field : "items" }
            : {}),
        ...(element.type === "text" || element.type === "divider"
            ? { text: typeof element.text === "string" ? element.text.slice(0, 500) : "" }
            : {}),
        alignment: ["left", "center", "right"].includes(element.alignment) ? element.alignment : "left",
        fontSize: Math.min(32, Math.max(9, Number(element.fontSize) || 14)),
        width: Math.min(100, Math.max(25, Number(element.width) || 100)),
        bold: element.bold !== false,
    }));

export const createBillTemplate = (overrides = {}) => {
    const isCashierLayout = overrides.layout === "lassi-shop";
    const horizontalPaddingMm = clampPaddingMm(overrides.horizontalPaddingMm, isCashierLayout ? 4 : 3);
    const cashierSidePaddingMm = isCashierLayout ? Math.max(4, horizontalPaddingMm) : horizontalPaddingMm;
    return {
        id: overrides.id || `template-${Date.now()}`,
        name: overrides.name || "New bill layout",
        layout: overrides.layout || "classic",
        kotTemplateVersion: Number(overrides.kotTemplateVersion) || (overrides.layout === "kot" ? 3 : undefined),
        paperWidthVersion: Number(overrides.paperWidthVersion) || 1,
        paperWidth: Number(overrides.paperWidth) || 80,
        alignment: overrides.alignment || "center",
        fontFamily: overrides.fontFamily || "verdana",
        fontSize: Math.min(24, Math.max(10, Number(overrides.fontSize) || 14)),
        horizontalPaddingMm,
        leftPaddingMm: clampPaddingMm(overrides.leftPaddingMm, cashierSidePaddingMm),
        rightPaddingMm: clampPaddingMm(overrides.rightPaddingMm, cashierSidePaddingMm),
        topPaddingMm: clampPaddingMm(overrides.topPaddingMm, isCashierLayout ? 3 : 2),
        bottomPaddingMm: clampPaddingMm(overrides.bottomPaddingMm, isCashierLayout ? 8 : 2),
        kotBottomFeedLines: Math.min(20, Math.max(0, Number(overrides.kotBottomFeedLines ?? 0))),
        contentPadding: Math.min(16, Math.max(0, Number(overrides.contentPadding ?? 8))),
        lineHeight: Math.min(2, Math.max(1, Number(overrides.lineHeight) || 1.35)),
        rowSpacing: Math.min(12, Math.max(0, Number(overrides.rowSpacing ?? 4))),
        cellPadding: Math.min(8, Math.max(0, Number(overrides.cellPadding ?? 4))),
        itemNameWidth: Math.min(70, Math.max(30, Number(overrides.itemNameWidth ?? 54))),
        quantityWidth: Math.min(30, Math.max(10, Number(overrides.quantityWidth ?? 16))),
        dividerStyle: ["dotted", "dashed", "solid", "double", "none"].includes(overrides.dividerStyle) ? overrides.dividerStyle : "dashed",
        titleText: overrides.titleText || "",
        titleSize: Math.min(28, Math.max(10, Number(overrides.titleSize) || 16)),
        thermalRightMargin: Math.min(5, Math.max(0, Number(overrides.thermalRightMargin ?? 2))),
        businessName: overrides.businessName ?? "Lassi Shop",
        businessNameSize: Math.min(32, Math.max(12, Number(overrides.businessNameSize) || 19)),
        tagline: overrides.tagline ?? "Chill the Desi Way!",
        headerPhoneNumber: overrides.headerPhoneNumber ?? "9611648843",
        fssaiNumber: typeof overrides.fssaiNumber === "string"
            ? overrides.fssaiNumber
            : normalizeLegacyFssaiNumber(overrides.fssaiText),
        fssaiText: overrides.fssaiText ?? "",
        gstNumber: overrides.gstNumber ?? "",
        companyName: overrides.companyName ?? "Yusmira Enterprises",
        footerPhone: overrides.footerPhone ?? "9611648843",
        totalSize: Math.min(28, Math.max(12, Number(overrides.totalSize) || 17)),
        boldTotal: overrides.boldTotal !== false,
        logoDataUrl: typeof overrides.logoDataUrl === "string" ? overrides.logoDataUrl : "",
        footerText: overrides.footerText ?? (overrides.id === "classic" ? "Thank You & Visit Again" : "Thank you for visiting us"),
        headerText: overrides.headerText ?? "",
        fields: { ...allFields, ...(overrides.fields || {}) },
        fieldLabels: { ...DEFAULT_FIELD_LABELS, ...(overrides.fieldLabels || {}) },
        fieldOrder: Array.isArray(overrides.fieldOrder) ? overrides.fieldOrder : defaultFieldOrder,
        dividers: Array.isArray(overrides.dividers) ? overrides.dividers : [],
        customElements: normalizeCustomElements(overrides.customElements),
    };
};

export const defaultBillTemplates = [
    createBillTemplate({ id: "classic", name: "Full Bill", layout: "lassi-shop" }),
    createBillTemplate({
        id: "kitchen-compact",
        kotTemplateVersion: 3,
        paperWidthVersion: 1,
        name: "Kitchen KOT 80mm",
        layout: "kot",
        paperWidth: 80,
        alignment: "center",
        dividerStyle: "dotted",
        fontFamily: "verdana",
        fontSize: 14,
        titleSize: 16,
        businessNameSize: 14,
        horizontalPaddingMm: 8,
        kotBottomFeedLines: 2,
        contentPadding: 12,
        rowSpacing: 4,
        cellPadding: 4,
        itemNameWidth: 54,
        quantityWidth: 16,
        thermalRightMargin: 3,
        totalSize: 17,
        headerText: "",
        footerText: "",
        fields: {
            logo: false,
            businessName: true,
            tagline: false,
            fssai: false,
            gst: false,
            items: true,
            itemPrice: false,
            dateTime: true,
            billNumber: true,
            billType: true,
            cashierName: false,
            customerName: true,
            phone: false,
            address: false,
            tableNumber: true,
            deliveryCharges: false,
            parcelCharges: false,
            subtotal: false,
            total: false,
            discount: false,
            note: true,
            footer: false,
            companyName: false,
            footerPhone: false,
        },
        fieldOrder: ["dateTime", "billNumber", "billType", "divider:kot-customer", "customerName", "tableNumber", "businessName", "divider:kot-items", "items", "divider:kot-notes", "note"],
        dividers: [{ id: "kot-customer", label: "" }, { id: "kot-items", label: "" }, { id: "kot-notes", label: "" }],
        fieldLabels: { dateTime: "", billNumber: "KOT -", billType: "", customerName: "Name", businessName: "Biller", tableNumber: "Table No", item: "Item", quantity: "Qty.", note: "Customer Notes" },
    }),
];

export const normalizeBillTemplate = (template, fallback = defaultBillTemplates[0]) => {
    const fssaiNumber = typeof template?.fssaiNumber === "string"
        ? template.fssaiNumber
        : normalizeLegacyFssaiNumber(template?.fssaiText);
    const normalized = createBillTemplate({ ...fallback, ...(template || {}), fssaiNumber });
    if (normalized.id === "classic" && normalized.name === "Photo-style cashier bill") {
        normalized.name = "Full Bill";
    }
    normalized.fssaiText = fssaiNumber ? `FSSAI: ${fssaiNumber}` : "";
    if (template?.id === "classic" && template.layout === "classic") {
        normalized.layout = "lassi-shop";
        if (!template.footerText || template.footerText === "Thank you for visiting us") {
            normalized.footerText = "Thank You & Visit Again";
        }
    }
    if (normalized.layout === "lassi-shop") {
        const legacyPadding = clampPaddingMm(template?.horizontalPaddingMm, 4);
        normalized.leftPaddingMm = Math.max(4, clampPaddingMm(template?.leftPaddingMm, Math.max(4, legacyPadding)));
        normalized.rightPaddingMm = Math.max(4, clampPaddingMm(template?.rightPaddingMm, Math.max(4, legacyPadding)));
        normalized.horizontalPaddingMm = (normalized.leftPaddingMm + normalized.rightPaddingMm) / 2;
        normalized.topPaddingMm = clampPaddingMm(template?.topPaddingMm, 3);
        normalized.bottomPaddingMm = clampPaddingMm(template?.bottomPaddingMm, 8);
    }
    if (normalized.layout === "lassi-shop" && !String(template?.footerPhone || "").trim()) {
        normalized.footerPhone = "9611648843";
    }
    const savedOrder = Array.isArray(template?.fieldOrder) ? template.fieldOrder : [];
    const fieldOrder = savedOrder.includes("items")
        ? savedOrder
        : [...savedOrder.slice(0, 2), "items", ...savedOrder.slice(2)];
    return {
        ...normalized,
        fields: { ...fallback.fields, ...(template?.fields || {}) },
        fieldOrder: [...new Set([...fieldOrder, ...defaultFieldOrder])],
        dividers: Array.isArray(template?.dividers) ? template.dividers : [],
    };
};

const migrateKotDefaults = (template) => {
    const defaults = defaultBillTemplates.find((entry) => entry.id === "kitchen-compact");
    const previousDefaultOrder = ["dateTime", "billNumber", "billType", "customerName", "tableNumber", "divider:kot-biller", "businessName", "divider:kot-items", "items", "divider:kot-notes", "note"];
    const usesPreviousDefaultOrder = !Array.isArray(template.fieldOrder)
        || JSON.stringify(template.fieldOrder) === JSON.stringify(previousDefaultOrder);
    const migrated = {
        ...defaults,
        ...template,
        paperWidth: 80,
        paperWidthVersion: 1,
        name: template.name === "Kitchen KOT 58mm" ? defaults.name : (template.name || defaults.name),
        alignment: defaults.alignment,
        dividerStyle: defaults.dividerStyle,
        businessName: template.businessName || defaults.businessName,
        fields: { ...defaults.fields, ...template.fields },
        fieldLabels: { ...defaults.fieldLabels, ...template.fieldLabels },
        fieldOrder: usesPreviousDefaultOrder ? defaults.fieldOrder : (template.fieldOrder || defaults.fieldOrder),
        dividers: usesPreviousDefaultOrder ? defaults.dividers : (template.dividers || defaults.dividers),
        kotTemplateVersion: 3,
    };
    const defaultMigrations = {
        fontSize: [14, 14],
        titleSize: [16, 16],
        lineHeight: [1.35, 1.35],
        contentPadding: [8, 12],
        rowSpacing: [4, 4],
        cellPadding: [4, 4],
        itemNameWidth: [54, 54],
        quantityWidth: [16, 16],
        thermalRightMargin: [2, 3],
        horizontalPaddingMm: [3, 8],
        kotBottomFeedLines: [0, 2],
        businessNameSize: [14, 14],
        totalSize: [17, 17],
    };
    for (const [key, [oldValue, newValue]] of Object.entries(defaultMigrations)) {
        if (template[key] === undefined || Number(template[key]) === oldValue) migrated[key] = newValue;
    }
    return migrated;
};

export const normalizeBillTemplates = (templates) => {
    if (!Array.isArray(templates) || templates.length === 0) return defaultBillTemplates.map((template) => normalizeBillTemplate(template));
    let cashierTemplate = null;
    let kotTemplate = null;
    for (const template of templates) {
        if (!template || typeof template !== "object") continue;
        const isLegacyKot = template?.id === "kitchen-compact" && Number(template.kotTemplateVersion) < 3;
        const hasSavedWidth = Number(template?.paperWidthVersion) >= 1;
        const migrated = isLegacyKot
            ? migrateKotDefaults(template)
            : { ...template, paperWidth: hasSavedWidth ? template.paperWidth : 80, paperWidthVersion: 1 };
        const normalized = normalizeBillTemplate(migrated);
        if (!cashierTemplate && (normalized.layout === "lassi-shop" || normalized.id === "classic")) {
            normalized.id = "classic";
            normalized.layout = "lassi-shop";
            cashierTemplate = normalized;
        }
        if (!kotTemplate && (normalized.layout === "kot" || normalized.id === "kitchen-compact")) {
            normalized.id = "kitchen-compact";
            normalized.layout = "kot";
            kotTemplate = normalized;
        }
    }
    return [
        cashierTemplate || normalizeBillTemplate(defaultBillTemplates[0]),
        kotTemplate || normalizeBillTemplate(defaultBillTemplates[1]),
    ];
};

export const normalizeBillTemplateSelection = (selectedIds = {}, templates = defaultBillTemplates) => {
    const hasLayout = (id, layout) => templates.some((template) => template.id === id && template.layout === layout);
    return {
        cashier: hasLayout(selectedIds.cashier, "lassi-shop") ? selectedIds.cashier : "classic",
        kitchen: hasLayout(selectedIds.kitchen, "kot") ? selectedIds.kitchen : "kitchen-compact",
    };
};

export const readLocalBillTemplates = () => {
    try {
        return normalizeBillTemplates(JSON.parse(localStorage.getItem(BILL_TEMPLATES_STORAGE_KEY)));
    } catch {
        return defaultBillTemplates;
    }
};

export const saveLocalBillTemplates = (templates) => {
    const normalized = normalizeBillTemplates(templates);
    localStorage.setItem(BILL_TEMPLATES_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
};
