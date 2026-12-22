import { BILL_TEMPLATES_STORAGE_KEY } from "./billTemplates";

export const BUSINESS_PROFILE_STORAGE_KEY = "tyep-business-profile-v1";
export const BUSINESS_PROFILE_UPDATED_EVENT = "tyep-business-profile-updated";

const readJson = (key, fallback) => {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value || fallback;
    } catch {
        return fallback;
    }
};

export const defaultBusinessProfile = () => ({
    schemaVersion: 1,
    businessName: "",
    tagline: "",
    logoDataUrl: "",
    legalName: "",
    businessType: "restaurant",
    addressLines: "",
    city: "",
    state: "",
    pinCode: "",
    phone: "",
    whatsapp: "",
    email: "",
    website: "",
    gstRegistered: false,
    gstin: "",
    gstScheme: "regular",
    defaultGstRate: 0,
    pricesIncludeTax: false,
    printGstin: true,
    fssaiNumber: "",
    fssaiExpiry: "",
    printFssai: true,
    pan: "",
    ownerName: "",
    ownerPhone: "",
    ownerEmail: "",
    adminUsername: "",
    quickPin: "",
    businessDayCutoff: "04:00",
    openingHours: "",
    closingHours: "",
    timezone: "Asia/Kolkata",
    currency: "INR",
    numberFormat: "Indian",
    orderTypes: ["Table", "Parcel", "Takeaway", "Delivery"],
    deliveryCharge: 0,
    parcelCharge: 0,
    serviceChargePercent: 0,
    paymentMethods: ["Cash", "UPI", "Card", "Other"],
    upiId: "",
    tableCount: 0,
    tableNames: [],
    tableSections: [],
    kotNumberingStyle: "daily",
    kitchenStations: [],
    cashierPrinter: "",
    kotPrinter: "",
    paperWidth: 80,
    dotsPerLine: 576,
    printMethod: "direct",
    printerCashierName: true,
    footerMessage: "",
    showLogo: true,
    menuChoice: "empty",
    computerRole: "host",
    pairingCode: "",
    backupFolder: "",
    usbBackupFolder: "",
    completedSteps: [],
    wizardStep: 0,
    wizardCompleted: false,
    bannerDismissed: false,
    lastUpdated: null,
});

export const readBusinessProfile = () => {
    const profile = readJson(BUSINESS_PROFILE_STORAGE_KEY, null);
    if (profile) return { ...defaultBusinessProfile(), ...profile };
    const printerSettings = readJson("tyep-printer-settings-v1", null);
    const syncedProfile = printerSettings?.businessProfile;
    return syncedProfile ? { ...defaultBusinessProfile(), ...syncedProfile } : null;
};

export const saveBusinessProfile = (profile, { complete = false } = {}) => {
    if (!profile || typeof profile !== "object") throw new Error("The business profile could not be read.");
    const next = {
        ...defaultBusinessProfile(),
        ...profile,
        schemaVersion: 1,
        wizardCompleted: complete ? true : profile.wizardCompleted === true,
        lastUpdated: complete || profile.lastUpdated ? new Date().toISOString() : profile.lastUpdated,
    };
    localStorage.setItem(BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(next));

    try {
        const printerSettings = readJson("tyep-printer-settings-v1", {}) || {};
        localStorage.setItem("tyep-printer-settings-v1", JSON.stringify({
            ...printerSettings,
            businessProfile: next,
        }));
    } catch (error) {
        throw new Error(`The business profile was saved, but printer settings could not store it: ${error.message}`);
    }

    const templates = readJson(BILL_TEMPLATES_STORAGE_KEY, null);
    if (Array.isArray(templates)) {
        const updated = templates.map((template) => ({
            ...template,
            businessName: next.businessName || template.businessName,
            tagline: next.tagline || template.tagline,
            logoDataUrl: next.logoDataUrl || template.logoDataUrl,
            companyName: next.legalName || template.companyName,
            footerPhone: next.phone || template.footerPhone,
            gstNumber: next.printGstin ? next.gstin : "",
            fssaiNumber: next.printFssai ? next.fssaiNumber : "",
        }));
        localStorage.setItem(BILL_TEMPLATES_STORAGE_KEY, JSON.stringify(updated));
    }
    window.dispatchEvent(new Event(BUSINESS_PROFILE_UPDATED_EVENT));
    return next;
};

export const syncBusinessProfileFromBillTemplate = (template) => {
    if (!template || typeof template !== "object") return readBusinessProfile();
    const profile = readBusinessProfile() || defaultBusinessProfile();
    return saveBusinessProfile({
        ...profile,
        businessName: template.businessName ?? profile.businessName,
        tagline: template.tagline ?? profile.tagline,
        logoDataUrl: template.logoDataUrl ?? profile.logoDataUrl,
        legalName: template.companyName ?? profile.legalName,
        phone: template.footerPhone ?? profile.phone,
        gstin: template.gstNumber ?? profile.gstin,
        fssaiNumber: template.fssaiNumber ?? profile.fssaiNumber,
    });
};

export const dismissBusinessProfileBanner = () => {
    const profile = readBusinessProfile();
    saveBusinessProfile(profile ? { ...profile, bannerDismissed: true } : { ...defaultBusinessProfile(), bannerDismissed: true });
};

export const prefillBusinessProfile = () => {
    const existing = readBusinessProfile();
    if (existing) return existing;
    const templates = readJson(BILL_TEMPLATES_STORAGE_KEY, null);
    const selected = Array.isArray(templates)
        ? (templates.find((template) => template.id === "classic") || templates[0])
        : null;
    const printer = readJson("tyep-printer-settings-v1", null) || {};
    return {
        ...defaultBusinessProfile(),
        businessName: selected?.businessName || "",
        tagline: selected?.tagline || "",
        logoDataUrl: selected?.logoDataUrl || "",
        legalName: selected?.companyName || "",
        phone: selected?.footerPhone || "",
        gstin: selected?.gstNumber || "",
        fssaiNumber: selected?.fssaiNumber || "",
        cashierPrinter: typeof printer.cashier === "string" ? printer.cashier : printer.cashier?.host || "",
        kotPrinter: typeof printer.kitchen === "string" ? printer.kitchen : printer.kitchen?.host || "",
        dotsPerLine: printer.dotsPerLine?.cashier || 576,
        printMethod: printer.printMethod || "direct",
    };
};

export const validatePin = (value) => /^\d{6}$/.test(String(value || "").trim());
export const validatePhone = (value) => /^\d{10}$/.test(String(value || "").trim());
export const validateEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
export const validatePan = (value) => /^[A-Z]{5}\d{4}[A-Z]$/.test(String(value || "").trim().toUpperCase());
export const validateFssai = (value) => /^\d{14}$/.test(String(value || "").trim());

const gstinCharset = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const validateGstin = (value) => {
    const gstin = String(value || "").trim().toUpperCase();
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
        return "Enter a GSTIN with 15 valid characters.";
    }
    const chars = gstin.slice(0, 14).split("");
    let factor = 1;
    let sum = 0;
    for (const char of chars) {
        let digit = gstinCharset.indexOf(char);
        if (digit < 0) return "Enter a valid GSTIN.";
        digit *= factor;
        sum += Math.floor(digit / 36) + (digit % 36);
        factor = factor === 1 ? 2 : 1;
    }
    const checksum = (36 - (sum % 36)) % 36;
    return gstinCharset[checksum] === gstin.charAt(14)
        ? ""
        : "The GSTIN check character is not valid.";
};
