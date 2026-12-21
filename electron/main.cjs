const { app, BrowserWindow, ipcMain, dialog, nativeImage, shell, Menu, session, clipboard } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const crypto = require("node:crypto");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const WebSocket = require("ws");
const { zipSync, strToU8 } = require("fflate");
const {
    appendRawPrintFinish,
    decodeEscPosRaster,
    encodeEscPosRaster,
    formatKotPaymentStatusLine,
    getPrintThreshold,
    getPrintableWidthMm,
    isBlankRasterBitmap,
    normalizeDotsPerLine,
    normalizePrintDarkness,
    normalizePrintMethod,
    rasterizeLogoBitmap,
    rasterBitmapToRgba,
    trimTrailingWhiteRows,
    wrapTextByWords,
} = require("./print-core.cjs");
const { sendRawToWindowsPrinter } = require("./print-spooler.cjs");
const { mergeClientOrders } = require("./order-sync.cjs");
const { readPerformanceSettings, writePerformanceSettings } = require("./performance-settings.cjs");
const {
    initializeDatabase,
    defaultCatalog,
    getDatabaseSnapshot,
    replaceDatabaseSnapshot,
    getCatalogFromDb,
    saveCatalogToDb,
    getTableNamesFromDb,
    saveTablesToDb,
    getOrdersFromDb,
    saveOrdersToDb,
    getHeldOrdersFromDb,
    saveHeldOrdersToDb,
    getCustomersFromDb,
    getCustomerByPhoneFromDb,
    updateCustomerNotesInDb,
    prepareCleanWindowsData,
} = require("./db-core.cjs");

if (!app.isPackaged) {
    try {
        fs.readFileSync(path.join(__dirname, "../.env"), "utf8").split(/\r?\n/).forEach((line) => {
            const match = line.match(/^(PFL_(?:KITCHEN|CASHIER)_PRINTER)=(.*)$/);
            if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, "");
        });
    } catch (error) {
        if (error.code !== "ENOENT") console.error("Could not read development printer settings:", error.message);
    }
}

const authenticatedUsers = new Map();
const syncPasswordHashCache = new Map();
const passwordHashForSync = (username, password) => {
    const key = `${username}\0${crypto.createHash("sha256").update(String(password)).digest("hex")}`;
    if (!syncPasswordHashCache.has(key)) {
        const salt = crypto.randomBytes(16);
        const derived = crypto.scryptSync(String(password), salt, 64);
        syncPasswordHashCache.set(key, `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`);
    }
    return syncPasswordHashCache.get(key);
};
const passwordMatches = (password, account) => {
    if (typeof account?.passwordHash !== "string") return account?.password === password;
    const match = account.passwordHash.match(/^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/i);
    if (!match) return false;
    const [, saltHex, hashHex] = match;
    const expected = Buffer.from(hashHex, "hex");
    const actual = crypto.scryptSync(String(password), Buffer.from(saltHex, "hex"), expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const sharedUserDataDir = process.env.TYEP_USER_DATA
    ? path.resolve(process.env.TYEP_USER_DATA)
    : path.join(app.getPath("appData"), "Tyep POS");
fs.mkdirSync(sharedUserDataDir, { recursive: true });
if (app.getPath("userData") !== sharedUserDataDir) app.setPath("userData", sharedUserDataDir);

try {
    if (readPerformanceSettings(app.getPath("userData")).disableHardwareAcceleration) {
        app.disableHardwareAcceleration();
    }
} catch (error) {
    console.error("Could not apply the saved performance settings:", error.message);
}

const settingsPath = () => path.join(app.getPath("userData"), "printer-settings.json");
const syncSettingsPath = () => path.join(app.getPath("userData"), "sync-settings.json");
const syncClientsPath = () => path.join(app.getPath("userData"), "sync-clients.json");
const usersPath = () => path.join(app.getPath("userData"), "users.json");
const shopStaffPath = () => path.join(app.getPath("userData"), "shop-staff.json");
const updaterLogPath = () => path.join(app.getPath("userData"), "updater.log");
const logUpdaterError = (error) => {
    const message = error instanceof Error ? error.stack || error.message : String(error);
    const entry = `${new Date().toISOString()} Auto-update error: ${message}\n`;
    console.error(entry.trimEnd());
    try {
        fs.appendFileSync(updaterLogPath(), entry, "utf8");
    } catch (writeError) {
        console.error("Could not write auto-update error to updater.log:", writeError.message);
    }
};
const readShopStaff = () => {
    try {
        const staff = JSON.parse(fs.readFileSync(shopStaffPath(), "utf8"));
        if (!Array.isArray(staff)) throw new Error("shop-staff.json must contain an array");
        return staff.map((member) => normalizeShopStaff(member));
    } catch (error) {
        if (error.code === "ENOENT") return [];
        console.error("Could not read shop-staff.json:", error.message);
        throw error;
    }
};
const writeShopStaff = (staff) => {
    if (!Array.isArray(staff)) throw new Error("Shop staff must be a list.");
    const targetPath = shopStaffPath();
    const temporaryPath = `${targetPath}.tmp`;
    try {
        fs.writeFileSync(temporaryPath, JSON.stringify(staff.map((member) => normalizeShopStaff(member)), null, 2), { encoding: "utf8", mode: 0o600 });
        fs.renameSync(temporaryPath, targetPath);
        return staff;
    } catch (error) {
        try { fs.rmSync(temporaryPath, { force: true }); } catch {}
        throw error;
    }
};
const readSyncSettings = () => {
    try {
        const saved = JSON.parse(fs.readFileSync(syncSettingsPath(), "utf8"));
        return {
            mode: saved?.mode === "client" ? "client" : "host",
            enabled: Boolean(saved?.enabled),
            host: String(saved?.host || "").trim(),
            port: Number(saved?.port || 4099),
        };
    } catch {
        return { mode: "host", enabled: false, host: "", port: 4099 };
    }
};
const writeSyncSettings = (settings = {}) => {
    const next = {
        mode: settings?.mode === "client" ? "client" : "host",
        enabled: Boolean(settings?.enabled),
        host: String(settings?.host || "").trim(),
        port: Number(settings?.port || 4099),
    };
    fs.writeFileSync(syncSettingsPath(), JSON.stringify(next, null, 2));
    return next;
};
const readUsers = () => {
    try {
        const storedUsers = JSON.parse(fs.readFileSync(usersPath(), "utf8"));
        if (!Array.isArray(storedUsers)) throw new Error("users.json must contain an array");
        return storedUsers;
    } catch (error) {
        if (error.code === "ENOENT") return [];
        console.error("Could not read users.json:", error.message);
        throw error;
    }
};
const writeUsers = (users) => {
    if (!Array.isArray(users)) throw new Error("Users must be an array");
    const targetPath = usersPath();
    const temporaryPath = `${targetPath}.tmp`;
    try {
        fs.writeFileSync(temporaryPath, JSON.stringify(users, null, 2), { encoding: "utf8", mode: 0o600 });
        fs.renameSync(temporaryPath, targetPath);
        return users;
    } catch (error) {
        try { fs.rmSync(temporaryPath, { force: true }); } catch {}
        throw error;
    }
};
const requireAuthenticatedUser = (event, roles) => {
    const user = authenticatedUsers.get(event.sender.id);
    if (!user) throw new Error("Sign in is required for this operation.");
    if (roles && !roles.includes(user.role)) throw new Error("Your account is not permitted to perform this operation.");
    return user;
};
const canManageUserTarget = (currentUser, target) => {
    if (currentUser.role === "Admin") return true;
    if (currentUser.role === "Manager") {
        return target.username === currentUser.username || ["Assistant Manager", "Cashier"].includes(target.role);
    }
    return currentUser.role === "Assistant Manager" && target.username === currentUser.username;
};
const normalizeStaffProfile = (profile = {}) => {
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
        throw new Error("Staff profile must be an object.");
    }
    const fields = ["phone", "address", "email", "emergencyContact", "notes"];
    const limits = { phone: 50, address: 500, email: 254, emergencyContact: 200, notes: 2000 };
    const normalized = {};
    for (const field of fields) {
        const value = profile[field] ?? "";
        if (typeof value !== "string" || value.length > limits[field]) {
            throw new Error(`Staff ${field} must be ${limits[field]} characters or fewer.`);
        }
        normalized[field] = value.trim();
    }
    const photo = profile.photo ?? "";
    if (typeof photo !== "string" || photo.length > 1_400_000
        || (photo && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo))) {
        throw new Error("Staff photo must be a PNG, JPEG, or WebP image smaller than 1 MB.");
    }
    normalized.photo = photo;
    return normalized;
};
const normalizeShopStaff = (member) => {
    if (!member || typeof member !== "object" || Array.isArray(member)) {
        throw new Error("Shop staff member must be an object.");
    }
    const id = typeof member.id === "string" ? member.id.trim() : "";
    const name = typeof member.name === "string" ? member.name.trim() : "";
    const jobTitle = typeof member.jobTitle === "string" ? member.jobTitle.trim() : "";
    if (!id || id.length > 100 || !name || name.length > 120 || !jobTitle || jobTitle.length > 120) {
        throw new Error("Shop staff requires a valid ID, name, and job title.");
    }
    return {
        id,
        memberType: "shop-staff",
        name,
        jobTitle,
        staffProfile: normalizeStaffProfile(member.staffProfile),
    };
};
const publicUser = (user, includeStaffProfile = false) => ({
    name: user.name,
    username: user.username,
    role: user.role,
    originalUsername: user.originalUsername || user.username,
    ...(includeStaffProfile ? { memberType: "pos-user", staffProfile: normalizeStaffProfile(user.staffProfile) } : {}),
});
const getAccountSetupStatus = () => ({
    needsSetup: readUsers().length === 0,
    isSyncClient: readSyncSettings().mode === "client",
});
const createInitialAdmin = (event, details = {}) => {
    if (readSyncSettings().mode === "client") {
        throw new Error("Create the first Admin account on the sync host. This client will receive it after it connects.");
    }
    if (readUsers().length > 0) throw new Error("An account already exists. Sign in with an existing Admin account.");

    const accountDetails = details && typeof details === "object" && !Array.isArray(details) ? details : {};
    const name = typeof accountDetails.name === "string" ? accountDetails.name.trim() : "";
    const username = typeof accountDetails.username === "string" ? accountDetails.username.trim() : "";
    const password = typeof accountDetails.password === "string" ? accountDetails.password : "";
    if (!name || name.length > 120) throw new Error("Enter a name of 120 characters or fewer.");
    if (!username || username.length > 120) throw new Error("Enter a username of 120 characters or fewer.");
    if (password.length < 8 || password.length > 256) throw new Error("Choose a password between 8 and 256 characters long.");

    const admin = {
        name,
        username,
        password,
        role: "Admin",
        originalUsername: username,
        staffProfile: normalizeStaffProfile(),
    };
    writeUsers([admin]);
    authenticatedUsers.set(event.sender.id, { username, role: "Admin" });
    event.sender.once("destroyed", () => authenticatedUsers.delete(event.sender.id));
    broadcastSyncState();
    return { name, username, role: "Admin" };
};
const setManagedUsers = (event, users) => {
    const currentUser = requireAuthenticatedUser(event, ["Admin", "Manager", "Assistant Manager"]);
    if (readSyncSettings().mode === "client") {
        throw new Error("Manage staff accounts on the sync host. Changes will be available on this device after it reconnects.");
    }
    if (!Array.isArray(users)) throw new Error("Users must be a list.");
    const existingUsers = readUsers();

    if (currentUser.role === "Admin") {
        const updatedUsers = users.map((user) => {
            const originalUsername = String(user.originalUsername || user.username || "").trim();
            const existing = existingUsers.find((candidate) => candidate.originalUsername === originalUsername || candidate.username === originalUsername);
            const password = typeof user.password === "string" && user.password.length ? user.password : existing?.password;
            if (!user.username || !user.name || !password) throw new Error(`Name, username, and password are required for ${user.username || "each account"}.`);
            if (!["Admin", "Manager", "Assistant Manager", "Cashier"].includes(user.role)) {
                throw new Error(`Unsupported POS user role for ${user.username}.`);
            }
            return {
                ...user,
                password,
                originalUsername,
                staffProfile: normalizeStaffProfile(user.staffProfile ?? existing?.staffProfile),
            };
        });
        if (!updatedUsers.some((user) => user.role === "Admin")) {
            throw new Error("Keep at least one Admin account so you can manage Tyep POS.");
        }
        if (new Set(updatedUsers.map((user) => user.username)).size !== updatedUsers.length) {
            throw new Error("Usernames must be unique.");
        }
        writeUsers(updatedUsers);
        const updatedCurrentUser = updatedUsers.find((user) => user.originalUsername === currentUser.username || user.username === currentUser.username);
        if (updatedCurrentUser) authenticatedUsers.set(event.sender.id, { username: updatedCurrentUser.username, role: updatedCurrentUser.role });
        broadcastSyncState();
        return updatedUsers.map((user) => publicUser(user, true));
    }

    const manageableUsers = existingUsers.filter((target) => canManageUserTarget(currentUser, target));
    if (users.length !== manageableUsers.length) throw new Error("You cannot add or remove user accounts.");
    const submittedUsers = new Map(users.map((user) => [user.originalUsername || user.username, user]));
    if (submittedUsers.size !== manageableUsers.length) throw new Error("The user list contains duplicate accounts.");

    let passwordChanged = false;
    const updatedUsers = existingUsers.map((target) => {
        const targetKey = target.originalUsername || target.username;
        const submitted = submittedUsers.get(targetKey);
        if (!submitted) return target;
        if (submitted.name !== target.name || submitted.username !== target.username || submitted.role !== target.role) {
            throw new Error("You can only change passwords for permitted accounts.");
        }
        if (submitted.password !== undefined) {
            if (typeof submitted.password !== "string" || !submitted.password.length) throw new Error("Enter a new password.");
            passwordChanged = true;
            return { ...target, password: submitted.password };
        }
        return target;
    });
    if (!passwordChanged) throw new Error("Enter a new password.");
    writeUsers(updatedUsers);
    broadcastSyncState();
    return manageableUsers.map((target) => {
        const updated = updatedUsers.find((candidate) => (candidate.originalUsername || candidate.username) === (target.originalUsername || target.username));
        return publicUser(updated);
    });
};
const saveCatalogWithRole = (event, catalog) => {
    const user = requireAuthenticatedUser(event, ["Admin", "Manager", "Assistant Manager", "Cashier"]);
    if (user.role === "Manager") {
        const currentCatalog = getCatalogFromDb(app);
        const categories = Array.isArray(catalog?.categories) ? catalog.categories : [];
        if (!Array.isArray(catalog?.menuItems)) throw new Error("Menu items must be a list.");
        if (new Set(categories).size !== categories.length || categories.some((category) => typeof category !== "string" || !category.trim())) {
            throw new Error("Categories must be unique, non-empty names.");
        }
        if (currentCatalog.categories.some((category) => !categories.includes(category))) {
            throw new Error("Managers can add categories but cannot remove existing categories.");
        }
    } else if (user.role !== "Admin") {
        const currentCatalog = getCatalogFromDb(app);
        if (JSON.stringify(catalog?.categories) !== JSON.stringify(currentCatalog.categories)
            || JSON.stringify(catalog?.menuItems) !== JSON.stringify(currentCatalog.menuItems)) {
            throw new Error("Your account can update inventory only; menu changes require an Admin or Manager.");
        }
    }
    return saveCatalogToDb(app, catalog);
};
const normalizePrinterSetting = (value) => {
    if (typeof value === "object" && value && value.host) {
        return {
            type: value.type === "ip" ? "ip" : "ip",
            host: String(value.host || "").trim(),
            port: Number(value.port || 9100),
        };
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return "";
        if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(trimmed)) {
            return { type: "ip", host: trimmed, port: 9100 };
        }
        return trimmed;
    }
    return "";
};

const defaultReceiptOptions = {
    logo: true,
    businessName: true,
    tagline: true,
    fssai: true,
    gst: true,
    items: true,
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

const normalizeLegacyFssaiNumber = (value) => {
    const text = String(value || "").trim();
    if (!text || /^f(?:a)?ssai\s*:?\s*$/i.test(text)) return "";
    return text.replace(/^f(?:a)?ssai\s*:?\s*/i, "").trim();
};
const normalizePaddingMm = (value, fallback) => Math.min(10, Math.max(0, Number(value ?? fallback)));

const defaultBillTemplates = [
    { id: "classic", name: "Photo-style cashier bill", layout: "lassi-shop", paperWidth: 80, alignment: "center", horizontalPaddingMm: 4, leftPaddingMm: 4, rightPaddingMm: 4, topPaddingMm: 3, bottomPaddingMm: 8, businessName: "Lassi Shop", tagline: "Chill the Desi Way!", headerPhoneNumber: "9611648843", fssaiNumber: "", fssaiText: "", footerPhone: "9611648843", companyName: "Yusmira Enterprises", gstNumber: "", footerText: "Thank You & Visit Again", headerText: "", fields: defaultReceiptOptions },
    { id: "kitchen-compact", kotTemplateVersion: 3, paperWidthVersion: 1, name: "Kitchen KOT 80mm", layout: "kot", paperWidth: 80, alignment: "center", dividerStyle: "dotted", fontFamily: "verdana", fontSize: 14, titleSize: 16, businessNameSize: 14, horizontalPaddingMm: 8, kotBottomFeedLines: 2, contentPadding: 12, rowSpacing: 4, cellPadding: 4, itemNameWidth: 54, quantityWidth: 16, thermalRightMargin: 3, totalSize: 17, businessName: "Lassi Shop", tagline: "", fssaiNumber: "", fssaiText: "", gstNumber: "", companyName: "", footerPhone: "", footerText: "", headerText: "", fields: { ...defaultReceiptOptions, logo: false, customerName: true, phone: false, address: false, deliveryCharges: false, parcelCharges: false, subtotal: false, itemPrice: false, total: false, discount: false, footer: false, dateTime: true, billNumber: true, billType: true, cashierName: false, tableNumber: true, businessName: true, tagline: false, fssai: false, gst: false, companyName: false, footerPhone: false }, fieldOrder: ["dateTime", "billNumber", "billType", "divider:kot-customer", "customerName", "tableNumber", "businessName", "divider:kot-items", "items", "divider:kot-notes", "note"], dividers: [{ id: "kot-customer", label: "" }, { id: "kot-items", label: "" }, { id: "kot-notes", label: "" }], fieldLabels: { dateTime: "", billNumber: "KOT -", billType: "", customerName: "Name", businessName: "Biller", tableNumber: "Table No", item: "Item", quantity: "Qty.", note: "Customer Notes" } },
];

const normalizeReceiptOptions = (value = {}) => ({
    ...defaultReceiptOptions,
    ...(value && typeof value === "object" ? value : {}),
});

const normalizeBillTemplates = (value) => {
    if (!Array.isArray(value) || value.length === 0) return defaultBillTemplates;
    const templates = value.map((template) => {
        let saved = template && typeof template === "object" ? template : {};
        const defaultKot = defaultBillTemplates.find((entry) => entry.id === "kitchen-compact");
        if (saved.id === "kitchen-compact" && !(Number(saved.kotTemplateVersion) >= 3)) {
            const previousDefaultOrder = ["dateTime", "billNumber", "billType", "customerName", "tableNumber", "divider:kot-biller", "businessName", "divider:kot-items", "items", "divider:kot-notes", "note"];
            const usesPreviousDefaultOrder = !Array.isArray(saved.fieldOrder)
                || JSON.stringify(saved.fieldOrder) === JSON.stringify(previousDefaultOrder);
            const migratedName = saved.name === "Kitchen KOT 58mm" ? defaultKot.name : (saved.name || defaultKot.name);
            saved = {
                ...saved,
                ...defaultKot,
                ...saved,
                name: migratedName,
                paperWidth: 80,
                paperWidthVersion: 1,
                businessName: saved.businessName || defaultKot.businessName,
                fields: { ...defaultKot.fields, ...saved.fields },
                fieldLabels: { ...defaultKot.fieldLabels, ...saved.fieldLabels },
                fieldOrder: usesPreviousDefaultOrder ? defaultKot.fieldOrder : saved.fieldOrder || defaultKot.fieldOrder,
                dividers: usesPreviousDefaultOrder ? defaultKot.dividers : saved.dividers || defaultKot.dividers,
                kotTemplateVersion: 3,
            };
            const defaultsByVersion = {
                fontSize: [14, 14], titleSize: [16, 16], lineHeight: [1.35, 1.35],
                contentPadding: [8, 12], rowSpacing: [4, 4], cellPadding: [4, 4],
                itemNameWidth: [54, 54], quantityWidth: [16, 16], thermalRightMargin: [2, 3],
                horizontalPaddingMm: [3, 8], kotBottomFeedLines: [0, 2],
                businessNameSize: [14, 14], totalSize: [17, 17],
            };
            for (const [key, [oldValue, newValue]] of Object.entries(defaultsByVersion)) {
                if (template?.[key] === undefined || Number(template[key]) === oldValue) saved[key] = newValue;
            }
        }
        const normalized = {
            ...defaultBillTemplates[0],
            ...saved,
            paperWidth: Number(saved.paperWidthVersion) >= 1 && Number(saved.paperWidth) === 58 ? 58 : 80,
            paperWidthVersion: 1,
            fields: normalizeReceiptOptions(saved.fields),
        };
        normalized.fssaiNumber = typeof saved.fssaiNumber === "string"
            ? saved.fssaiNumber
            : normalizeLegacyFssaiNumber(saved.fssaiText);
        normalized.fssaiText = normalized.fssaiNumber ? `FSSAI: ${normalized.fssaiNumber}` : "";
        if (saved.id === "classic" && saved.layout === "classic") {
            normalized.layout = "lassi-shop";
            if (!saved.footerText || saved.footerText === "Thank you for visiting us") {
                normalized.footerText = "Thank You & Visit Again";
            }
        }
        if (normalized.layout === "lassi-shop" && !String(saved.footerPhone || "").trim()) {
            normalized.footerPhone = "9611648843";
        }
        if (normalized.layout === "lassi-shop") {
            const legacyPadding = normalizePaddingMm(saved.horizontalPaddingMm, 4);
            normalized.leftPaddingMm = Math.max(4, normalizePaddingMm(saved.leftPaddingMm, Math.max(4, legacyPadding)));
            normalized.rightPaddingMm = Math.max(4, normalizePaddingMm(saved.rightPaddingMm, Math.max(4, legacyPadding)));
            normalized.horizontalPaddingMm = (normalized.leftPaddingMm + normalized.rightPaddingMm) / 2;
            normalized.topPaddingMm = normalizePaddingMm(saved.topPaddingMm, 3);
            normalized.bottomPaddingMm = normalizePaddingMm(saved.bottomPaddingMm, 8);
        }
        return normalized;
    });
    const cashierTemplate = templates.find((template) => template.layout === "lassi-shop" || template.id === "classic");
    const kotTemplate = templates.find((template) => template.layout === "kot" || template.id === "kitchen-compact");
    if (cashierTemplate) {
        cashierTemplate.id = "classic";
        cashierTemplate.layout = "lassi-shop";
    }
    if (kotTemplate) {
        kotTemplate.id = "kitchen-compact";
        kotTemplate.layout = "kot";
    }
    return [
        cashierTemplate || defaultBillTemplates[0],
        kotTemplate || defaultBillTemplates[1],
    ];
};

const createEscPosLogo = (template, logoDarkness) => {
    if (!template?.logoDataUrl || template.fields?.logo === false) return null;
    const image = nativeImage.createFromDataURL(template.logoDataUrl);
    if (image.isEmpty()) throw new Error("The saved custom logo could not be decoded.");

    const sourceSize = image.getSize();
    const targetWidth = template.paperWidth === 58 ? 384 : 512;
    const scale = Math.min(targetWidth / sourceSize.width, 256 / sourceSize.height);
    if (!Number.isFinite(scale) || scale <= 0) throw new Error("The saved custom logo has invalid dimensions.");
    const width = Math.max(1, Math.round(sourceSize.width * scale));
    const height = Math.max(1, Math.round(sourceSize.height * scale));
    const bitmap = image.resize({ width, height, quality: "best" }).toBitmap();
    if (bitmap.length < width * height * 4) throw new Error("The saved custom logo could not be converted for this printer.");
    const bytesPerRow = Math.ceil(width / 8);
    const raster = rasterizeLogoBitmap(width, height, bitmap, logoDarkness);

    return Buffer.concat([
        Buffer.from([0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, height & 0xff, height >> 8]),
        raster,
        Buffer.from([0x0a]),
    ]);
};

const embedDefaultReceiptLogo = (html, logoDarkness = 75) => {
    const imageMarkup = html.match(/<img\b[^>]*alt="Lassi Shop logo"[^>]*>/i)?.[0];
    if (!imageMarkup) return html;
    let updatedMarkup = imageMarkup;
    const source = imageMarkup.match(/\bsrc="([^"]*)"/i)?.[1];
    if (source && !source.startsWith("data:image/")) {
        const logoPath = path.join(app.getAppPath(), "dist", "Logo-print.png");
        const image = nativeImage.createFromPath(logoPath);
        if (image.isEmpty()) throw new Error("The bill logo could not be loaded. Check the Logo.png file and try again.");
        updatedMarkup = updatedMarkup.replace(source, image.toDataURL());
    }
    const brightness = (1.8 - normalizePrintDarkness(logoDarkness, 75) * 0.016).toFixed(2);
    const styleMatch = updatedMarkup.match(/\bstyle="([^"]*)"/i);
    if (styleMatch) {
        updatedMarkup = updatedMarkup.replace(styleMatch[0], `style="${styleMatch[1]}; filter: brightness(${brightness})"`);
    } else {
        updatedMarkup = updatedMarkup.replace(/>$/, ` style="filter: brightness(${brightness})">`);
    }
    return html.replace(imageMarkup, updatedMarkup);
};

const appendPrinterLog = (entry) => {
    const line = `${new Date().toISOString()} ${entry}\n`;
    try {
        fs.appendFileSync(path.join(app.getPath("userData"), "printer.log"), line, "utf8");
    } catch (error) {
        console.error("Could not write printer.log:", error.message);
    }
};

const isSyncClientMode = () => {
    const syncSettings = readSyncSettings();
    return syncSettings.enabled && syncSettings.mode === "client";
};

const saveRasterProofImages = (captureName, width, height, raster, decodedRaster, capturedImage) => {
    if (isSyncClientMode()) return;
    const directory = path.join(app.getPath("userData"), "print-captures");
    fs.mkdirSync(directory, { recursive: true });
    const safeName = String(captureName || "receipt").replace(/[^a-z0-9_-]/gi, "-");
    const prefix = `${Date.now()}-${safeName}-${crypto.randomUUID()}`;
    const sentImage = nativeImage.createFromBitmap(rasterBitmapToRgba(width, height, raster), { width, height });
    const decodedImage = nativeImage.createFromBitmap(
        rasterBitmapToRgba(decodedRaster.width, decodedRaster.height, decodedRaster.bitmap),
        { width: decodedRaster.width, height: decodedRaster.height },
    );
    fs.writeFileSync(path.join(directory, `${prefix}-capture.png`), capturedImage.toPNG());
    fs.writeFileSync(path.join(directory, `${prefix}-sent.png`), sentImage.toPNG());
    fs.writeFileSync(path.join(directory, `${prefix}-decoded.png`), decodedImage.toPNG());

    const sentFiles = fs.readdirSync(directory)
        .filter((name) => name.endsWith("-sent.png"))
        .sort()
        .reverse();
    for (const oldSentFile of sentFiles.slice(20)) {
        const oldPrefix = oldSentFile.slice(0, -"-sent.png".length);
        for (const suffix of ["-capture.png", "-sent.png", "-decoded.png"]) {
            const oldFile = path.join(directory, `${oldPrefix}${suffix}`);
            if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
        }
    }
};

const saveWindowsPrintProof = (destination, image) => {
    if (isSyncClientMode()) return;
    const directory = path.join(app.getPath("userData"), "print-captures");
    fs.mkdirSync(directory, { recursive: true });
    const prefix = `${Date.now()}-${destination}-${crypto.randomUUID()}`;
    fs.writeFileSync(path.join(directory, `${prefix}-windows-driver.png`), image.toPNG());
    const savedProofs = fs.readdirSync(directory)
        .filter((name) => name.endsWith("-windows-driver.png"))
        .sort()
        .reverse();
    for (const oldProof of savedProofs.slice(20)) fs.unlinkSync(path.join(directory, oldProof));
};

const renderCashierHtmlToEscPos = async (html, paperWidth, pageWidthMm, hasBottomFeedSpace, captureName = "", includeFinish = true, dotsPerLine, printDarkness = 50) => {
    const rollWidth = Number(paperWidth) === 58 ? 58 : 80;
    const printerWidth = normalizeDotsPerLine(dotsPerLine, rollWidth === 58 ? 384 : 576);
    if (rollWidth === 58 && printerWidth !== 384) {
        throw new Error("A 58 mm bill must use 384 dots per line. Change the printer setting and try again.");
    }
    const printableWidthMm = getPrintableWidthMm(printerWidth);
    const pageWidth = Number(pageWidthMm) || (rollWidth === 58 ? 58 : 80);
    const viewportWidth = Math.round((pageWidth / 25.4) * 96);
    const captureX = Math.round((((pageWidth - printableWidthMm) / 2) / 25.4) * 96);
    const captureWidth = Math.round((printableWidthMm / 25.4) * 96);
    const printWindow = new BrowserWindow({
        show: false,
        frame: false,
        backgroundColor: "#ffffff",
        width: viewportWidth,
        height: 3000,
        webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
    });

    try {
        await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        const pageHeight = await printWindow.webContents.executeJavaScript(`(async () => {
            if (document.fonts?.ready) await document.fonts.ready;
            const imageResults = await Promise.all([...document.images].map(async (image) => {
                try {
                    if (typeof image.decode === "function") await image.decode();
                    else if (!image.complete) await new Promise((resolve) => {
                        image.onload = resolve;
                        image.onerror = resolve;
                    });
                    return image.complete && image.naturalWidth > 0;
                } catch {
                    return false;
                }
            }));
            if (imageResults.some((loaded) => !loaded)) {
                throw new Error("The bill logo did not finish loading, so the bill was not sent.");
            }
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            return Math.ceil(Math.max(
                document.body?.scrollHeight || 0,
                document.body?.getBoundingClientRect().height || 0,
            ));
        })()`);
        if (!Number.isFinite(pageHeight) || pageHeight <= 0 || pageHeight > 24000) {
            throw new Error("Could not measure the bill image. It was not sent to the printer.");
        }

        printWindow.setContentSize(viewportWidth, pageHeight);
        await new Promise((resolve) => setTimeout(resolve, 50));
        const capturedImage = await printWindow.webContents.capturePage({
            x: captureX,
            y: 0,
            width: captureWidth,
            height: pageHeight,
        });
        if (capturedImage.isEmpty()) throw new Error("Could not capture the cashier bill image.");

        const resizedImage = capturedImage.resize({ width: printerWidth, quality: "best" });
        const { width, height: originalHeight } = resizedImage.getSize();
        const renderedBitmap = resizedImage.toBitmap();
        if (width !== printerWidth || originalHeight <= 0 || renderedBitmap.length < width * originalHeight * 4) {
            throw new Error("Could not convert the cashier bill to the printer's image format.");
        }
        if (isBlankRasterBitmap(renderedBitmap, printerWidth)) {
            throw new Error("The rendered bill is blank. It was not sent to the printer.");
        }
        const { height, bitmap } = trimTrailingWhiteRows(renderedBitmap, width, 64);

        const bytesPerRow = Math.ceil(width / 8);
        const raster = Buffer.alloc(bytesPerRow * height);
        const threshold = getPrintThreshold(printDarkness);
        let currentErrors = new Float32Array(width + 2);
        let nextErrors = new Float32Array(width + 2);

        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const pixel = (y * width + x) * 4;
                const blue = bitmap[pixel];
                const green = bitmap[pixel + 1];
                const red = bitmap[pixel + 2];
                const alpha = bitmap[pixel + 3] / 255;
                const luminance = (red * 0.299 + green * 0.587 + blue * 0.114) * alpha + 255 * (1 - alpha);
                const errorIndex = x + 1;
                const adjustedLuminance = Math.min(255, Math.max(0, luminance + currentErrors[errorIndex]));
                const quantized = adjustedLuminance < threshold ? 0 : 255;
                const error = adjustedLuminance - quantized;

                if (quantized === 0) raster[y * bytesPerRow + Math.floor(x / 8)] |= 0x80 >> (x % 8);
                currentErrors[errorIndex + 1] += error * (7 / 16);
                nextErrors[errorIndex - 1] += error * (3 / 16);
                nextErrors[errorIndex] += error * (5 / 16);
                nextErrors[errorIndex + 1] += error * (1 / 16);
            }
            const previousErrors = currentErrors;
            currentErrors = nextErrors;
            nextErrors = previousErrors;
            nextErrors.fill(0);
        }

        const rasterCommands = encodeEscPosRaster(width, height, raster);
        const decodedRaster = decodeEscPosRaster(rasterCommands);
        if (decodedRaster.width !== width || decodedRaster.height !== height || !decodedRaster.bitmap.equals(raster)) {
            throw new Error("The printer image did not match the ESC/POS data. It was not sent.");
        }
        saveRasterProofImages(captureName, width, height, raster, decodedRaster, resizedImage);

        return Buffer.concat([
            Buffer.from([0x1b, 0x40]),
            rasterCommands,
            ...(includeFinish
                ? [
                    ...(hasBottomFeedSpace ? [] : [Buffer.from([0x1b, 0x64, 0x03])]),
                    Buffer.from([0x1d, 0x56, 0x00]),
                ]
                : []),
        ]);
    } finally {
        if (!printWindow.isDestroyed()) printWindow.close();
    }
};

const readPrinterSettings = () => {
    try {
        const saved = JSON.parse(fs.readFileSync(settingsPath(), "utf8"));
        const rawSelectedIds = saved?.selectedBillTemplateIds || {
            kitchen: saved?.selectedBillTemplateId === "kitchen-compact" ? "kitchen-compact" : "kitchen-compact",
            cashier: saved?.selectedBillTemplateId === "kitchen-compact" ? "classic" : (saved?.selectedBillTemplateId || "classic"),
        };
        const selectedBillTemplateIds = {
            kitchen: rawSelectedIds.kitchen === "kitchen-compact" ? "kitchen-compact" : "kitchen-compact",
            cashier: rawSelectedIds.cashier === "classic" ? "classic" : "classic",
        };
        const billTemplates = normalizeBillTemplates(saved?.billTemplates);
        const getDefaultDots = (destination) => {
            const template = billTemplates.find((entry) => entry.id === selectedBillTemplateIds[destination]);
            return template?.paperWidth === 58 ? 384 : 576;
        };
        return {
            kitchen: normalizePrinterSetting(saved?.kitchen),
            cashier: normalizePrinterSetting(saved?.cashier),
            dotsPerLine: {
                kitchen: normalizeDotsPerLine(saved?.dotsPerLine?.kitchen, getDefaultDots("kitchen")),
                cashier: normalizeDotsPerLine(saved?.dotsPerLine?.cashier, getDefaultDots("cashier")),
            },
            printDarkness: normalizePrintDarkness(saved?.printDarkness),
            logoDarkness: normalizePrintDarkness(saved?.logoDarkness, 75),
            receiptOptions: normalizeReceiptOptions(saved?.receiptOptions || saved?.options),
            billTemplates,
            selectedBillTemplateId: "classic",
            selectedBillTemplateIds,
            printCashierToKitchen: saved?.printCashierToKitchen === true,
            printMethod: normalizePrintMethod(saved?.printMethod),
        };
    } catch {
        return {
            kitchen: normalizePrinterSetting(process.env.PFL_KITCHEN_PRINTER || ""),
            cashier: normalizePrinterSetting(process.env.PFL_CASHIER_PRINTER || ""),
            dotsPerLine: { kitchen: 576, cashier: 576 },
            printDarkness: 50,
            logoDarkness: 75,
            receiptOptions: normalizeReceiptOptions(),
            billTemplates: defaultBillTemplates,
            selectedBillTemplateId: "classic",
            selectedBillTemplateIds: { kitchen: "kitchen-compact", cashier: "classic" },
            printCashierToKitchen: false,
            printMethod: "direct",
        };
    }
};

const resolvePrinterSetting = async (event, destination) => {
    const configured = readPrinterSettings()[destination];
    if (configured && (typeof configured === "string" ? configured.trim() : configured.host)) {
        return configured;
    }
    throw new Error(`No bill printer chosen. Select the ${destination} printer and press Save.`);
};

const writePrinterSettings = (settings) => {
    const current = readPrinterSettings();
    const rawSelectedIds = settings?.selectedBillTemplateIds || current.selectedBillTemplateIds;
    const normalized = {
        kitchen: normalizePrinterSetting(settings?.kitchen),
        cashier: normalizePrinterSetting(settings?.cashier),
        dotsPerLine: {
            kitchen: normalizeDotsPerLine(settings?.dotsPerLine?.kitchen, current.dotsPerLine?.kitchen),
            cashier: normalizeDotsPerLine(settings?.dotsPerLine?.cashier, current.dotsPerLine?.cashier),
        },
        printDarkness: normalizePrintDarkness(settings?.printDarkness ?? current.printDarkness),
        logoDarkness: normalizePrintDarkness(settings?.logoDarkness ?? current.logoDarkness, 75),
        receiptOptions: normalizeReceiptOptions(settings?.receiptOptions || settings?.options),
        billTemplates: normalizeBillTemplates(settings?.billTemplates || current.billTemplates),
        selectedBillTemplateId: "classic",
        selectedBillTemplateIds: {
            kitchen: "kitchen-compact",
            cashier: rawSelectedIds?.cashier === "classic" ? "classic" : "classic",
        },
        printCashierToKitchen: settings?.printCashierToKitchen ?? current.printCashierToKitchen ?? false,
        printMethod: normalizePrintMethod(settings?.printMethod ?? current.printMethod),
    };
    fs.writeFileSync(settingsPath(), JSON.stringify(normalized, null, 2));
    return normalized;
};

const KOT_CHARACTERS_PER_LINE = 48;

const createEscPosReceipt = (order, destination, template, logoDarkness) => {
    const isKotTemplate = template?.layout === "kot";
    const paperColumns = isKotTemplate && template?.paperWidth !== 58
        ? KOT_CHARACTERS_PER_LINE
        : template?.paperWidth === 58 ? 32 : 42;
    const thermalRightMargin = Math.min(5, Math.max(0, Number(template?.thermalRightMargin ?? 2)));
    const horizontalPaddingMm = Math.min(8, Math.max(0, Number(template?.horizontalPaddingMm ?? 3)));
    const horizontalPaddingColumns = isKotTemplate
        ? Math.min(4, Math.max(0, Math.round(horizontalPaddingMm * paperColumns / (template?.paperWidth === 58 ? 58 : 72))))
        : 0;
    const width = isKotTemplate
        ? paperColumns - horizontalPaddingColumns * 2
        : paperColumns - thermalRightMargin;
    const add = (line = "") => output.push(line);
    const output = [];
    const serializeOutput = () => Buffer.concat(output.map((part) => (
        Buffer.isBuffer(part) ? part : Buffer.from(`${part}\n`, "utf8")
    )));
    const fontSize = Math.min(24, Math.max(10, Number(template?.fontSize) || 14));
    const textMode = (size) => size >= 16 ? 0x18 : size >= 13 ? 0x08 : 0x00;
    const escText = (text, size = fontSize, shouldBold = true) => `\x1b\x21${String.fromCharCode(textMode(size) | (shouldBold ? 0x08 : 0x00))}${text}\x1b\x21\x00`;
    const bold = (text, size = fontSize) => escText(text, size, true);
    const alignment = template?.alignment || "center";
    const padding = isKotTemplate ? 0 : Math.min(4, Math.max(0, Math.floor(Number(template?.contentPadding || 0) / 6)));
    const wrapText = (value, maxWidth) => {
        const lines = [];
        for (const paragraph of String(value ?? "").split(/\r?\n/)) {
            let line = "";
            for (const word of paragraph.split(/\s+/).filter(Boolean)) {
                if (word.length > maxWidth) {
                    if (line) lines.push(line);
                    line = "";
                    for (let index = 0; index < word.length; index += maxWidth) {
                        const part = word.slice(index, index + maxWidth);
                        if (part.length === maxWidth) lines.push(part);
                        else line = part;
                    }
                } else if (!line) {
                    line = word;
                } else if (line.length + word.length + 1 <= maxWidth) {
                    line += ` ${word}`;
                } else {
                    lines.push(line);
                    line = word;
                }
            }
            if (line) lines.push(line);
        }
        return lines.length ? lines : [""];
    };
    const addWrappedText = (text, size = fontSize, shouldBold = true) => {
        if (!String(text ?? "")) return;
        wrapText(text, Math.max(1, width - padding * 2)).forEach((line) => add(escText(line, size, shouldBold)));
    };
    const addWrappedNote = (text, {
        maxWidth = Math.max(1, width - padding - 2),
        size = Math.max(10, fontSize - 2),
        indent = padding + 2,
    } = {}) => {
        wrapTextByWords(text, maxWidth).forEach((line) => add(`${" ".repeat(indent)}${escText(line, size, false)}`));
    };
    const leftRight = (left, right, options = {}) => {
        const rightLines = wrapText(right, Math.max(1, Math.min(10, width - padding - 1)));
        const leftWidth = Math.max(1, width - padding - rightLines[0].length - 1);
        const leftLines = wrapText(left, leftWidth);
        const lineCount = Math.max(leftLines.length, rightLines.length);
        return Array.from({ length: lineCount }, (_, index) => {
            const leftText = leftLines[index] || "";
            const rightText = rightLines[index] || "";
            const spaces = " ".repeat(Math.max(width - padding - leftText.length - rightText.length, 1));
            const formattedLeft = options.boldLeft ? bold(leftText, options.size || fontSize) : leftText;
            const formattedRight = options.boldRight ? bold(rightText, options.size || fontSize) : rightText;
            return `${" ".repeat(padding)}${formattedLeft}${spaces}${formattedRight}`;
        }).join("\n");
    };
    const dividerStyle = ["dashed", "solid", "double", "none"].includes(template?.dividerStyle) ? template.dividerStyle : "dashed";
    const dashLine = dividerStyle === "none" ? "" : (dividerStyle === "double" ? "=" : "-").repeat(width - padding);
    const labels = { billNumber: "Bill", billType: "Type", dateTime: "Date", tableNumber: "Table", customerName: "Customer", phone: "Phone", subtotal: "Subtotal", deliveryCharges: "Delivery", parcelCharges: "Parcel", discount: "Discount", total: "Total", item: "Item", quantity: "Qty", itemPrice: "Amount", note: "Note", ...(template?.fieldLabels || {}) };
    const title = isKotTemplate ? "" : (template?.titleText || template?.headerText || (destination === "kitchen" ? "KITCHEN KOT" : "CASHIER BILL"));

    output.push("\x1b\x40");
    const fields = template?.fields || defaultReceiptOptions;
    if (order.transferInfo) {
        output.push("\x1b\x61\x01");
        addWrappedText("TABLE TRANSFER", Number(template?.titleSize) || fontSize);
        add(dashLine);
        addWrappedText(`Bill: ${order.orderNumber || "-"}`);
        addWrappedText(`From: ${order.transferInfo.fromTable}`);
        addWrappedText(`To: ${order.transferInfo.toTable}`);
        output.push("\n\n");
        output.push("\x1d\x56\x00");
        return serializeOutput();
    }
    if (destination === "kitchen" && order.kotAction === "cancel-items") {
        output.push("\x1b\x61\x01");
        addWrappedText("ITEM REMOVED", Number(template?.titleSize) || fontSize);
        output.push("\x1b\x61\x00");
        addWrappedText(`Bill No.: ${order.orderNumber || "-"}`);
        const orderLocation = order.orderType === "Table"
            ? `Table: ${order.orderDetails?.tableNumber || order.tableNumber || "-"}`
            : order.orderDetails?.customerName || order.customerName || order.orderType || "Order";
        addWrappedText(orderLocation);
        add(dashLine);
        for (const item of order.cart || []) {
            wrapText(`${Number(item.quantity || 1)} x ${item.name || ""}`, Math.max(1, width - padding))
                .forEach((line) => add(line));
        }
        output.push("\n\n");
        output.push("\x1d\x56\x00");
        return serializeOutput();
    }
    if (template?.layout === "lassi-shop") {
        const items = Array.isArray(order.cart) ? order.cart : [];
        const customerName = order.orderDetails?.customerName || order.customerName || "Walk-in";
        const phone = String(order.orderDetails?.phone || order.phone || "").replace(/\D/g, "");
        const address = order.orderDetails?.address || order.address || "";
        const receiptDate = new Date(order.createdAt);
        const dateText = Number.isNaN(receiptDate.getTime())
            ? ""
            : `${String(receiptDate.getDate()).padStart(2, "0")}/${String(receiptDate.getMonth() + 1).padStart(2, "0")}/${String(receiptDate.getFullYear()).slice(-2)} ${String(receiptDate.getHours()).padStart(2, "0")}:${String(receiptDate.getMinutes()).padStart(2, "0")}`;
        const typeText = order.orderType === "Table"
            ? "Dine In"
            : order.orderType === "Takeaway"
                ? "Take Away"
                : order.orderType || "Walk-in";
        const totalQuantity = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        const itemSubtotal = items.reduce((sum, item) => sum + (
            item.lineTotal !== undefined && item.lineTotal !== null && Number.isFinite(Number(item.lineTotal))
                ? Number(item.lineTotal)
                : Number(item.price || 0) * Number(item.quantity || 0)
        ), 0);

        output.push("\x1b\x61\x01");
        if (fields.logo && template?.logoDataUrl) output.push(createEscPosLogo(template, logoDarkness));
        if (fields.businessName) addWrappedText(template?.headerPhoneNumber || "9611648843", Number(template?.businessNameSize) || fontSize);
        output.push("\x1b\x61\x00");
        if (fields.customerName || fields.phone) {
            add(leftRight("Name:", `${customerName}${fields.phone && phone ? ` (M: ${phone})` : ""}`));
        }
        if (fields.address && address) add(leftRight("Addr:", address));
        if (fields.customerName || fields.phone || (fields.address && address)) add(dashLine);
        if (fields.dateTime || fields.billType) add(leftRight(fields.dateTime ? `Date: ${dateText}` : "", fields.billType ? typeText : ""));
        if (order.orderType === "Table" && fields.tableNumber && (order.orderDetails?.tableNumber || order.tableNumber)) {
            add(leftRight("Table:", order.orderDetails?.tableNumber || order.tableNumber));
        }
        if (fields.cashierName || fields.billNumber) {
            add(leftRight(
                fields.cashierName ? `Cashier: ${cashierName}` : "",
                fields.billNumber ? `Bill No.: ${order.orderNumber || "-"}` : "",
            ));
        }
        if (fields.items) {
            if (dashLine) add(dashLine);
            const baseColumns = paperColumns === 32
                ? { item: 11, quantity: 4, price: 7, amount: 10 }
                : { item: 18, quantity: 5, price: 8, amount: 11 };
            const columns = {
                ...baseColumns,
                item: Math.max(6, baseColumns.item - thermalRightMargin),
            };
            const rowText = (name, quantity, price, amount) => (
                `${name.padEnd(columns.item).slice(0, columns.item)}`
                + `${quantity.padStart(columns.quantity).slice(-columns.quantity)}`
                + `${price.padStart(columns.price).slice(-columns.price)}`
                + `${amount.padStart(columns.amount).slice(-columns.amount)}`
            );
            add(rowText("Item", "Qty.", "Price", "Amount"));
            items.forEach((item) => {
                const quantity = Number(item.quantity || 0);
                const price = Number(item.price || 0);
                const itemLines = wrapText(item.name || "", columns.item);
                itemLines.forEach((name, index) => add(rowText(
                    name,
                    index === 0 ? String(quantity) : "",
                    index === 0 ? String(Math.round(price)) : "",
                    index === 0 ? String(Math.round(
                        item.lineTotal !== undefined && item.lineTotal !== null && Number.isFinite(Number(item.lineTotal))
                            ? Number(item.lineTotal)
                            : price * quantity,
                    )) : "",
                )));
                if (item.note && fields.note) {
                    addWrappedNote(item.note, { maxWidth: Math.max(1, width - padding * 2), size: Math.max(10, fontSize - 2), indent: 0 });
                }
            });
            if (dashLine) add(dashLine);
        }
        if (fields.subtotal) add(leftRight(`Total Qty: ${totalQuantity}`, `Sub Total  ${Math.round(itemSubtotal)}`));
        if (fields.deliveryCharges && Number(order.charges?.Delivery || order.deliveryCharge || 0) > 0) {
            add(leftRight("Delivery Charge", String(Math.round(Number(order.charges?.Delivery || order.deliveryCharge)))));
        }
        if (fields.parcelCharges && Number(order.charges?.Parcel || order.parcelCharge || 0) > 0) {
            add(leftRight("Parcel Charge", String(Math.round(Number(order.charges?.Parcel || order.parcelCharge)))));
        }
        if (fields.discount && Number(order.discount || 0) > 0) add(leftRight("Discount", `-${Math.round(Number(order.discount))}`));
        if (fields.total) add(leftRight("Grand Total", `₹${Math.round(Number(order.total || 0))}`, {
            boldLeft: template?.boldTotal !== false,
            boldRight: template?.boldTotal !== false,
            size: Number(template?.totalSize) || fontSize,
        }));
        if (fields.footer) {
            output.push("\x1b\x61\x01");
            for (const footerLine of [template?.footerText, template?.fssaiText, template?.footerPhone ? `Phone: ${template.footerPhone}` : "", template?.gstNumber ? `GST: ${template.gstNumber}` : ""]) {
                if (String(footerLine || "").trim()) addWrappedText(footerLine);
            }
        }
        output.push("\n\n\n");
        output.push("\x1d\x56\x00");
        return serializeOutput();
    }
    if (isKotTemplate) {
        const kotLine = (text, shouldBold = false) => {
            wrapText(text, width).forEach((value) => {
                const left = Math.max(0, Math.floor((width - value.length) / 2));
                add(`${" ".repeat(left)}${shouldBold ? bold(value, Number(template?.titleSize) || fontSize) : value}`);
            });
        };
        const dividerCharacter = dividerStyle === "dotted" ? "." : dividerStyle === "double" ? "=" : "-";
        const kotDivider = dividerStyle === "none" ? "" : dividerCharacter.repeat(Math.max(0, width - padding));
        const date = new Date(order.createdAt);
        const kotDate = `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getFullYear()).slice(-2)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
        const kotType = order.orderType === "Table" ? "Dine In" : order.orderType === "Parcel" || order.orderType === "Takeaway" ? "Parcel/Take Away" : order.orderType || "Walk-in";
        const itemWidth = Math.max(8, Math.floor(width * (Number(template?.itemNameWidth) || 54) / 100));
        output.push("\x1b\x61\x01");
        if (fields.logo && template?.logoDataUrl) output.push(createEscPosLogo(template, logoDarkness));
        for (const field of template.fieldOrder || ["dateTime", "billNumber", "billType", "customerName", "tableNumber", "businessName", "items", "note"]) {
            if (field.startsWith("divider:")) {
                if (kotDivider) add(kotDivider);
                continue;
            }
            if (!fields[field]) continue;
            if (field === "dateTime") kotLine(kotDate);
            else if (field === "billNumber") kotLine(`${labels.billNumber} ${order.tokenNumber || order.orderNumber || "-"}`, true);
            else if (field === "billType") kotLine(kotType, true);
            else if (field === "customerName" && (order.orderDetails?.customerName || order.customerName)) add(leftRight(`${labels.customerName} :`, order.orderDetails?.customerName || order.customerName));
            else if (field === "tableNumber" && (order.orderDetails?.tableNumber || order.tableNumber)) add(leftRight(`${labels.tableNumber} :`, order.orderDetails?.tableNumber || order.tableNumber));
            else if (field === "businessName") add(leftRight(`${labels.businessName}:`, template.businessName || "Lassi Shop"));
            else if (field === "items") {
                add(leftRight(labels.item, labels.quantity));
                order.cart.forEach((item) => {
                    const nameLines = wrapText(item.name || "", itemWidth);
                    nameLines.forEach((name, index) => add(leftRight(name, index === 0 ? String(item.quantity ?? 1) : "", {
                        boldLeft: true,
                        size: Number(template?.fontSize) || fontSize,
                    })));
                    if (item.note && fields.note) {
                        addWrappedNote(`${labels.note}: ${item.note}`, {
                            maxWidth: Math.max(1, width - padding - 2),
                        });
                    }
                });
            } else if (field === "note" && order.orderNote) kotLine(`${labels.note}: ${order.orderNote}`, true);
        }
        add(bold(formatKotPaymentStatusLine(order.paymentStatus, width)));
        const bottomFeedLines = Math.min(20, Math.max(0, Number(template?.kotBottomFeedLines ?? 0)));
        if (bottomFeedLines > 0) output.push(`\x1b\x64${String.fromCharCode(bottomFeedLines)}`);
        output.push("\x1d\x56\x00");
        return serializeOutput();
    }

    output.push(alignment === "left" ? "\x1b\x61\x00" : alignment === "right" ? "\x1b\x61\x02" : "\x1b\x61\x01");
    if (fields.logo && template?.logoDataUrl) output.push(createEscPosLogo(template, logoDarkness));
    if (fields.businessName !== false) addWrappedText(template?.headerPhoneNumber || template?.businessName || "Lassi Shop", Number(template?.businessNameSize) || fontSize);
    addWrappedText(title, Number(template?.titleSize) || fontSize);
    output.push("\x1b\x61\x00");
    if (fields.billNumber) add(leftRight(labels.billNumber, destination === "kitchen" ? order.tokenNumber || order.orderNumber || "-" : order.orderNumber || "-"));
    if (fields.billType) add(leftRight(labels.billType, order.orderType || "Walk-in"));
    if (fields.dateTime) add(leftRight(labels.dateTime, new Date(order.createdAt).toLocaleString()));
    if (fields.customerName && (order.orderDetails?.customerName || order.customerName)) add(leftRight(labels.customerName, order.orderDetails?.customerName || order.customerName || "-"));
    if (fields.tableNumber && (order.orderDetails?.tableNumber || order.tableNumber)) add(leftRight(labels.tableNumber, order.orderDetails?.tableNumber || order.tableNumber));
    if (fields.phone && (order.orderDetails?.phone || order.phone)) add(leftRight(labels.phone, String(order.orderDetails?.phone || order.phone).replace(/\D/g, "")));
    if (fields.items !== false) {
        if (dashLine) add(dashLine);
        const hasAmounts = destination !== "kitchen" && fields.itemPrice !== false;
        add(leftRight(labels.item, hasAmounts ? labels.itemPrice : labels.quantity));
        const quantityWidth = Math.max(4, Math.floor(width * (Number(template?.quantityWidth) || 16) / 100));
        const rowSpacing = Math.min(3, Math.max(0, Math.round(Number(template?.rowSpacing ?? 4) / 3)));
        order.cart.forEach((item) => {
            const quantity = String(item.quantity ?? 1);
            const lineTotal = item.lineTotal !== undefined && item.lineTotal !== null && Number.isFinite(Number(item.lineTotal))
                ? Number(item.lineTotal)
                : item.price * item.quantity;
            const amount = hasAmounts ? `₹${Math.round(lineTotal)}` : "";
            const quantityAndAmount = amount ? `${quantity} ${amount}` : quantity;
            const itemWidth = Math.max(1, Math.min(
                width - quantityWidth - padding - 1,
                width - padding - Math.min(quantityAndAmount.length, 10) - 1,
            ));
            wrapText(item.name || "", itemWidth).forEach((name, index) => {
                add(leftRight(name, index === 0 ? quantityAndAmount : ""));
            });
            if (item.note && fields.note) {
                addWrappedNote(`${labels.note}: ${item.note}`, {
                    maxWidth: Math.max(1, width - padding - 2),
                });
            }
            for (let index = 0; index < rowSpacing; index += 1) add("");
        });
        if (dashLine) add(dashLine);
    }
    if (dashLine && fields.items === false) add(dashLine);
    if (fields.subtotal) add(leftRight(labels.subtotal, `₹${Math.round(order.subtotal || order.total || 0)}`));
    if (fields.deliveryCharges && Number(order.charges?.Delivery || order.deliveryCharge || 0) > 0) add(leftRight(labels.deliveryCharges, `₹${Math.round(Number(order.charges?.Delivery || order.deliveryCharge || 0))}`));
    if (fields.parcelCharges && Number(order.charges?.Parcel || order.parcelCharge || 0) > 0) add(leftRight(labels.parcelCharges, `₹${Math.round(Number(order.charges?.Parcel || order.parcelCharge || 0))}`));
    if (fields.discount && Number(order.discount || 0) > 0) add(leftRight(labels.discount, `-₹${Math.round(Number(order.discount || 0))}`));
    if (fields.total) add(leftRight(labels.total, `₹${Math.round(order.total)}`, {
        boldLeft: template?.boldTotal !== false,
        boldRight: template?.boldTotal !== false,
        size: Number(template?.totalSize) || fontSize,
    }));
    if (fields.note && order.orderNote) {
        wrapText(`${labels.note}: ${order.orderNote}`, Math.max(1, width - padding * 2))
            .forEach((line) => add(line));
    }
    if (fields.footer) {
        for (const footerLine of [template?.footerText, template?.fssaiText, template?.footerPhone ? `Phone: ${template.footerPhone}` : "", template?.gstNumber ? `GST: ${template.gstNumber}` : ""]) {
            if (String(footerLine || "").trim()) addWrappedText(footerLine);
        }
    }
    output.push("\n\n\n");
    output.push("\x1d\x56\x00");
    return serializeOutput();
};

const sendToNetworkPrinter = (printer, receiptBytes) => new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: printer.host, port: printer.port || 9100, timeout: 5000 });
    socket.on("connect", () => socket.end(receiptBytes, () => resolve({ printer: `${printer.host}:${printer.port || 9100}` })));
    socket.on("timeout", () => socket.destroy(new Error("Printer connection timed out")));
    socket.on("error", (error) => reject(new Error(`Could not connect to printer ${printer.host}:${printer.port || 9100}: ${error.message}`)));
});

const escapeXml = (value) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const createWorksheetXml = (rows) => {
    const sheetRows = rows.map((row, rowIndex) => {
        const cells = row.map((value, columnIndex) => {
            const column = String.fromCharCode(65 + (columnIndex % 26));
            const reference = `${column}${rowIndex + 1}`;
            if (typeof value === "number" && Number.isFinite(value)) {
                return `<c r="${reference}" t="n"><v>${value}</v></c>`;
            }
            return `<c r="${reference}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
        }).join("");
        return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
};

const createSalesXlsxBuffer = (overviewRows, salesRows) => {
    const files = {
        "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
        "_rels/.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
        "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Overview" sheetId="1" r:id="rId1"/><sheet name="Recent Orders" sheetId="2" r:id="rId2"/></sheets></workbook>`,
        "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`,
        "xl/worksheets/sheet1.xml": createWorksheetXml(overviewRows),
        "xl/worksheets/sheet2.xml": createWorksheetXml(salesRows),
    };
    return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)]))));
};

const isIpAddress = (value) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value);

let syncWebSocketServer = null;
let syncClients = new Set();
let syncClientDetails = new Map();
let pendingSyncClients = new Map();
let posWindow = null;
let fatalErrorDialogOpen = false;
let updateReady = false;
let updateStatus = "idle";
let updateAvailableVersion = "";
let updateReleaseNotes = "";
let lastUpdateCheckAt = null;

const applicationErrorLogPath = () => path.join(sharedUserDataDir, "application-errors.log");
const logApplicationError = (source, error) => {
    const message = error instanceof Error ? error.message : String(error || "Unknown error");
    const stack = error instanceof Error ? error.stack || "" : "";
    const entry = JSON.stringify({
        timestamp: new Date().toISOString(),
        source,
        message: message.slice(0, 4000),
        stack: stack.slice(0, 16000),
    });
    console.error(entry);
    try {
        fs.appendFileSync(applicationErrorLogPath(), `${entry}\n`, "utf8");
    } catch (writeError) {
        console.error("Could not write application-errors.log:", writeError.message);
    }
};
const notifyRendererOfError = (message) => {
    if (posWindow && !posWindow.isDestroyed()) {
        posWindow.webContents.send("tyep:app-error", { message });
    }
};

process.on("uncaughtException", (error) => {
    logApplicationError("main.uncaughtException", error);
    if (fatalErrorDialogOpen) return;
    fatalErrorDialogOpen = true;
    const message = "Tyep encountered a serious error. Your saved orders are on disk. Restart Tyep before continuing.";
    const showError = posWindow && !posWindow.isDestroyed()
        ? dialog.showMessageBox(posWindow, { type: "error", title: "Tyep needs to restart", message })
        : Promise.resolve(dialog.showErrorBox("Tyep needs to restart", message));
    void showError.then(() => app.exit(1), () => app.exit(1));
});

process.on("unhandledRejection", (reason) => {
    logApplicationError("main.unhandledRejection", reason);
    notifyRendererOfError("Tyep hit an unexpected error. Your saved orders are safe. Retry or reload the screen.");
});

const safeIpcHandle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, handler) => {
    safeIpcHandle(channel, async (event, ...args) => {
        try {
            return await handler(event, ...args);
        } catch (error) {
            logApplicationError(`ipc.${channel}`, error);
            notifyRendererOfError("Tyep could not complete that action. Your saved data was not discarded. Retry or cancel.");
            return {
                ok: false,
                error: error instanceof Error ? error.message : String(error || "Unexpected error"),
                code: "TYEP_IPC_ERROR",
            };
        }
    });
};

const sendUpdateStatus = (status, extra = {}) => {
    updateStatus = status;
    if (posWindow && !posWindow.isDestroyed()) {
        posWindow.webContents.send("tyep:update-status", { status, ...extra });
    }
};

const readApprovedSyncClients = () => {
    try {
        const saved = JSON.parse(fs.readFileSync(syncClientsPath(), "utf8"));
        if (!Array.isArray(saved)) throw new Error("sync-clients.json must contain an array");
        return saved.filter((client) => typeof client?.id === "string" && typeof client?.tokenHash === "string");
    } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
    }
};

const writeApprovedSyncClients = (clients) => {
    fs.writeFileSync(syncClientsPath(), JSON.stringify(clients, null, 2), { mode: 0o600 });
};

const hashSyncToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
const matchesSyncToken = (storedHash, token) => {
    const storedDigest = Buffer.from(storedHash, "hex");
    const providedDigest = Buffer.from(hashSyncToken(token), "hex");
    return storedDigest.length === providedDigest.length && crypto.timingSafeEqual(storedDigest, providedDigest);
};

const sendSyncMessage = (socket, message) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
};

const createSyncSnapshot = (ackUpdateId = "") => {
    const printerSettings = readPrinterSettings();
    const databaseTables = getDatabaseSnapshot(app).map((table) => table.tableName === "users"
        ? {
            ...table,
            rows: table.rows.map((row) => ({
                ...row,
                password: typeof row.password === "string" && /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/i.test(row.password)
                    ? row.password
                    : passwordHashForSync(row.username || "", row.password || ""),
            })),
        }
        : table);
    return {
        type: "sync-state",
        version: 1,
        appVersion: app.getVersion(),
        syncedAt: new Date().toISOString(),
        ...(ackUpdateId ? { ackUpdateId } : {}),
        databaseTables,
        catalog: getCatalogFromDb(app),
        tables: getTableNamesFromDb(app),
        orders: getOrdersFromDb(app),
        heldOrders: getHeldOrdersFromDb(app),
        users: readUsers().map((user) => ({
            name: user.name,
            username: user.username,
            role: user.role,
            originalUsername: user.originalUsername || user.username,
            passwordHash: user.passwordHash || passwordHashForSync(user.username, user.password),
            staffProfile: normalizeStaffProfile(user.staffProfile),
        })),
        shopStaff: readShopStaff(),
        printerSettings: {
            dotsPerLine: printerSettings.dotsPerLine,
            printDarkness: printerSettings.printDarkness,
            logoDarkness: printerSettings.logoDarkness,
            receiptOptions: printerSettings.receiptOptions,
            billTemplates: printerSettings.billTemplates,
            selectedBillTemplateId: printerSettings.selectedBillTemplateId,
            selectedBillTemplateIds: printerSettings.selectedBillTemplateIds,
            printCashierToKitchen: printerSettings.printCashierToKitchen,
            printMethod: printerSettings.printMethod,
        },
    };
};

const applySyncSnapshot = (snapshot) => {
    const settings = readSyncSettings();
    if (!settings.enabled || settings.mode !== "client") throw new Error("Only an enabled sync client can apply host data.");
    if (snapshot?.type !== "sync-state" || snapshot.version !== 1
        || !Array.isArray(snapshot.databaseTables)
        || !Array.isArray(snapshot.users)
        || !Array.isArray(snapshot.printerSettings?.billTemplates)
        || (snapshot.heldOrders !== undefined && !Array.isArray(snapshot.heldOrders))) {
        throw new Error("The sync host sent an invalid POS data snapshot.");
    }

    const users = snapshot.users.map((user) => {
        if (!user || typeof user.name !== "string" || typeof user.username !== "string"
            || typeof user.role !== "string" || !/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/i.test(user.passwordHash || "")) {
            throw new Error("The sync host sent an invalid user account.");
        }
        return {
            name: user.name,
            username: user.username,
            role: user.role,
            originalUsername: user.originalUsername || user.username,
            passwordHash: user.passwordHash,
            staffProfile: normalizeStaffProfile(user.staffProfile),
        };
    });
    const shopStaff = Array.isArray(snapshot.shopStaff)
        ? snapshot.shopStaff.map((member) => normalizeShopStaff(member))
        : [];
    replaceDatabaseSnapshot(app, snapshot.databaseTables);
    writeUsers(users);
    writeShopStaff(shopStaff);
    for (const [senderId, currentUser] of authenticatedUsers.entries()) {
        const updatedUser = users.find((user) => user.originalUsername === currentUser.username || user.username === currentUser.username);
        if (updatedUser) authenticatedUsers.set(senderId, { username: updatedUser.username, role: updatedUser.role });
        else authenticatedUsers.delete(senderId);
    }

    const localPrinterSettings = readPrinterSettings();
    writePrinterSettings({
        ...snapshot.printerSettings,
        kitchen: localPrinterSettings.kitchen,
        cashier: localPrinterSettings.cashier,
        dotsPerLine: snapshot.printerSettings.dotsPerLine,
        printMethod: localPrinterSettings.printMethod,
    });
    return createSyncSnapshot();
};

const sendSyncSnapshot = (socket) => sendSyncMessage(socket, createSyncSnapshot());

const notifyMainWindowOfSync = (snapshot) => {
    if (posWindow && !posWindow.isDestroyed()) posWindow.webContents.send("tyep:sync-state", snapshot);
};

const broadcastSyncState = (ackUpdateId = "") => {
    if (!syncWebSocketServer) return;
    const snapshot = createSyncSnapshot(ackUpdateId);
    const payload = JSON.stringify(snapshot);
    for (const socket of [...syncClients]) {
        if (socket.readyState === WebSocket.OPEN) socket.send(payload);
    }
};

const applyClientSyncUpdate = (payload) => {
    if (payload?.type === "orders-sync" && Array.isArray(payload.orders)) {
        const currentOrders = getOrdersFromDb(app);
        const deletedOrderIds = new Set(
            Array.isArray(payload.deletedOrderIds)
                ? payload.deletedOrderIds.filter((id) => typeof id === "string" || typeof id === "number").map(String)
                : [],
        );
        const mergedOrders = mergeClientOrders(
            currentOrders,
            payload.orders,
            [...deletedOrderIds],
        );
        const savedOrders = saveOrdersToDb(app, mergedOrders);
        const snapshot = createSyncSnapshot(payload.updateId);
        const serialized = JSON.stringify(snapshot);
        for (const socket of [...syncClients]) {
            if (socket.readyState === WebSocket.OPEN) socket.send(serialized);
        }
        broadcastOrdersToClients(savedOrders);
        if (posWindow && !posWindow.isDestroyed()) {
            posWindow.webContents.send("tyep:orders-synced", savedOrders);
        }
        notifyMainWindowOfSync(snapshot);
        return true;
    } else if (payload?.type === "catalog-sync"
        && Array.isArray(payload.catalog?.categories)
        && Array.isArray(payload.catalog?.menuItems)) {
        saveCatalogToDb(app, payload.catalog);
    } else if (payload?.type === "tables-sync" && Array.isArray(payload.tables)) {
        saveTablesToDb(app, payload.tables);
    } else if (payload?.type === "held-orders-sync" && Array.isArray(payload.heldOrders)) {
        saveHeldOrdersToDb(app, payload.heldOrders);
    } else if (payload?.type === "shop-staff-sync" && Array.isArray(payload.staff)) {
        writeShopStaff(payload.staff);
    } else if (payload?.type === "customer-notes-sync"
        && typeof payload.customerId === "string"
        && payload.customerId.startsWith("phone:")
        && typeof payload.notes === "string"
        && payload.notes.length <= 3000) {
        updateCustomerNotesInDb(app, payload.customerId, payload.notes);
    } else if (payload?.type === "printer-settings-sync"
        && payload.settings && typeof payload.settings === "object") {
        const current = readPrinterSettings();
        writePrinterSettings({
            ...payload.settings,
            kitchen: current.kitchen,
            cashier: current.cashier,
            dotsPerLine: payload.settings.dotsPerLine || current.dotsPerLine,
        });
    } else {
        return false;
    }

    const snapshot = createSyncSnapshot(payload.updateId);
    const serialized = JSON.stringify(snapshot);
    for (const socket of [...syncClients]) {
        if (socket.readyState === WebSocket.OPEN) socket.send(serialized);
    }
    notifyMainWindowOfSync(snapshot);
    return true;
};

const authorizeSyncClient = (socket, client, token) => {
    syncClients.add(socket);
    syncClientDetails.set(socket, {
        id: client.id,
        name: client.name || client.id,
        address: socket._socket?.remoteAddress || "Unknown",
        connectedAt: new Date().toISOString(),
    });
    sendSyncMessage(socket, { type: "sync-authorized", clientId: client.id, ...(token ? { token } : {}) });
    sendSyncSnapshot(socket);
};

const startSyncServer = () => {
    const settings = readSyncSettings();
    if (!settings.enabled || settings.mode !== "host") return;
    if (syncWebSocketServer) return;

    const server = new WebSocket.WebSocketServer({ host: "0.0.0.0", port: Number(settings.port || 4099) });
    server.on("connection", (socket) => {
        let isAuthorized = false;
        let pendingRequestId = null;
        const handshakeTimer = setTimeout(() => {
            if (!isAuthorized && !pendingRequestId) socket.close(4003, "Connection request timed out");
        }, 15000);
        socket.on("message", (raw) => {
            try {
                const payload = JSON.parse(raw.toString());
                if (!isAuthorized && payload?.type === "connection-request") {
                    if (pendingRequestId) return;
                    clearTimeout(handshakeTimer);
                    if (pendingSyncClients.size >= 32) {
                        sendSyncMessage(socket, { type: "auth-rejected" });
                        socket.close(4003, "Host has too many pending requests");
                        return;
                    }
                    pendingRequestId = crypto.randomUUID();
                    pendingSyncClients.set(pendingRequestId, {
                        id: pendingRequestId,
                        name: String(payload.clientName || "POS client").slice(0, 60),
                        address: socket._socket?.remoteAddress || "Unknown",
                        requestedAt: new Date().toISOString(),
                        socket,
                    });
                    sendSyncMessage(socket, { type: "connection-pending", requestId: pendingRequestId });
                    return;
                }

                if (!isAuthorized && payload?.type === "authenticate" && typeof payload.token === "string") {
                    clearTimeout(handshakeTimer);
                    const clients = readApprovedSyncClients();
                    const client = clients.find((candidate) => matchesSyncToken(candidate.tokenHash, payload.token));
                    if (!client) {
                        sendSyncMessage(socket, { type: "auth-rejected" });
                        socket.close(4003, "Not approved by host");
                        return;
                    }
                    isAuthorized = true;
                    authorizeSyncClient(socket, client);
                    return;
                }

                if (!isAuthorized) {
                    sendSyncMessage(socket, { type: "auth-required" });
                    socket.close(4003, "Host approval required");
                    return;
                }

                if (payload?.type === "ping") {
                    sendSyncMessage(socket, { type: "pong", from: "host", syncedAt: new Date().toISOString() });
                    return;
                }

                if (applyClientSyncUpdate(payload)) return;
            } catch (error) {
                console.error("Could not process synced POS data:", error);
            }
        });
        socket.on("close", () => {
            clearTimeout(handshakeTimer);
            syncClients.delete(socket);
            syncClientDetails.delete(socket);
            if (pendingRequestId) pendingSyncClients.delete(pendingRequestId);
        });
    });
    server.on("error", (error) => {
        console.error("POS sync host failed:", error.message);
        if (syncWebSocketServer === server) {
            syncWebSocketServer = null;
            syncClients.clear();
            syncClientDetails.clear();
            pendingSyncClients.clear();
        }
    });
    syncWebSocketServer = server;
};

const stopSyncServer = () => {
    if (!syncWebSocketServer) return;
    const server = syncWebSocketServer;
    syncWebSocketServer = null;
    for (const socket of [...syncClients]) socket.close();
    for (const request of pendingSyncClients.values()) request.socket.close();
    syncClients.clear();
    syncClientDetails.clear();
    pendingSyncClients.clear();
    server.close();
};

const broadcastOrdersToClients = (orders) => {
    if (!syncWebSocketServer) return;
    const payload = JSON.stringify({ type: "orders-sync", orders, syncedAt: new Date().toISOString() });
    for (const socket of [...syncClients]) {
        if (socket.readyState === WebSocket.OPEN) socket.send(payload);
    }
};

const createWindow = () => {
    const window = new BrowserWindow({
        width: 1440,
        height: 960,
        show: false,
        autoHideMenuBar: true,
        backgroundColor: "#1f1f1f",
        webPreferences: {
            preload: path.join(__dirname, "preload.cjs"),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    window.setMenuBarVisibility(false);
    window.webContents.session.setSpellCheckerEnabled(false);
    posWindow = window;
    window.on("closed", () => {
        if (posWindow === window) posWindow = null;
    });
    window.once("ready-to-show", () => window.show());
    window.loadFile(path.join(__dirname, "../dist/index.html"));
    return window;
};

const printOrder = async (event, payload = {}) => {
    const { html, order, destination, paperWidth, templateDestination } = payload;
    const layoutDestination = templateDestination || destination;
    if (typeof html !== "string" || !html.trim()) {
        throw new Error("This bill is empty, so it was not printed. Check the bill layout and try again.");
    }
    const savedSettings = readPrinterSettings();
    const printHtml = embedDefaultReceiptLogo(html, savedSettings.logoDarkness);
    if (process.env.CI === "true" && process.env.TYEP_FAKE_PRINTERS === "1") {
        const outputDirectory = path.join(app.getPath("userData"), "fake-printer-spool");
        fs.mkdirSync(outputDirectory, { recursive: true });
        const outputPath = path.join(outputDirectory, `${Date.now()}-${crypto.randomUUID()}.json`);
        fs.writeFileSync(outputPath, JSON.stringify({
            destination,
            templateDestination: layoutDestination,
            paperWidth,
            order,
            html: printHtml,
        }));
        return true;
    }
    const printer = await resolvePrinterSetting(event, destination);
    const networkPrinter = typeof printer === "object" && printer && printer.host
        ? { host: printer.host, port: Number(printer.port) || 9100 }
        : null;
    const templateId = savedSettings.selectedBillTemplateIds?.[layoutDestination] || savedSettings.selectedBillTemplateId;
    const selectedTemplate = savedSettings.billTemplates.find((template) => template.id === templateId) || savedSettings.billTemplates[0];
    const usesCashierReceiptLayout = layoutDestination === "cashier" && selectedTemplate.layout === "lassi-shop";

    if (networkPrinter) {
        if (!networkPrinter.host) throw new Error(`No ${destination} printer IP configured.`);
        const receiptBytes = layoutDestination === "cashier"
            ? await renderCashierHtmlToEscPos(
                printHtml,
                paperWidth || selectedTemplate.paperWidth,
                usesCashierReceiptLayout && Number(paperWidth || selectedTemplate.paperWidth) !== 58 ? 79 : Number(paperWidth || selectedTemplate.paperWidth),
                usesCashierReceiptLayout,
                `${layoutDestination}-ethernet`,
                true,
                savedSettings.dotsPerLine?.[destination],
                savedSettings.printDarkness,
            )
            : createEscPosReceipt(order, destination, selectedTemplate, savedSettings.logoDarkness);
        return sendToNetworkPrinter(networkPrinter, receiptBytes);
    }

    let deviceName = typeof printer === "string" ? printer.trim() : "";
    if (!deviceName) {
        throw new Error(`No ${destination} printer is available. Connect a printer or choose one in Printer Settings.`);
    }

    if (savedSettings.printMethod !== "windows") {
        try {
            let receiptBytes;
            if (layoutDestination === "cashier") {
                const rasterBytes = await renderCashierHtmlToEscPos(
                    printHtml,
                    paperWidth || selectedTemplate.paperWidth,
                    usesCashierReceiptLayout && Number(paperWidth || selectedTemplate.paperWidth) !== 58 ? 79 : Number(paperWidth || selectedTemplate.paperWidth),
                    usesCashierReceiptLayout,
                    `${layoutDestination}-direct`,
                    false,
                    savedSettings.dotsPerLine?.[destination],
                    savedSettings.printDarkness,
                );
                receiptBytes = appendRawPrintFinish(rasterBytes.subarray(2));
            } else {
                const textBytes = createEscPosReceipt(order, destination, selectedTemplate, savedSettings.logoDarkness);
                const cutIndex = textBytes.lastIndexOf(Buffer.from([0x1d, 0x56, 0x00]));
                const coreBytes = cutIndex >= 0 ? textBytes.subarray(2, cutIndex) : textBytes.subarray(2);
                receiptBytes = appendRawPrintFinish(coreBytes);
            }
            appendPrinterLog(`DIRECT printer="${deviceName}" destination=${layoutDestination} bytes=${receiptBytes.length} status=writing`);
            const result = await sendRawToWindowsPrinter(deviceName, receiptBytes);
            appendPrinterLog(`DIRECT printer="${deviceName}" destination=${layoutDestination} bytes=${receiptBytes.length} status=success`);
            return result;
        } catch (error) {
            appendPrinterLog(`DIRECT printer="${deviceName}" destination=${layoutDestination} status=failed reason=${error.message}`);
            throw error instanceof Error
                ? error
                : new Error(`Could not print directly to "${deviceName}". ${String(error)}`);
        }
    }

    const widthMm = Number(paperWidth) === 58 ? 58 : usesCashierReceiptLayout ? 79 : 80;
    const printWindow = new BrowserWindow({
        show: false,
        frame: false,
        useContentSize: true,
        width: Math.round((widthMm / 25.4) * 96),
        height: 3000,
        webPreferences: { backgroundThrottling: false },
    });
    try {
        await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(printHtml)}`);
        const pageHeightPx = await printWindow.webContents.executeJavaScript(`(async () => {
            if (document.fonts?.ready) await document.fonts.ready;
            const imageResults = await Promise.all([...document.images].map(async (image) => {
                try {
                    if (typeof image.decode === "function") await image.decode();
                    else if (!image.complete) await new Promise((resolve) => {
                        image.onload = resolve;
                        image.onerror = resolve;
                    });
                    return image.complete && image.naturalWidth > 0;
                } catch {
                    return false;
                }
            }));
            if (imageResults.some((loaded) => !loaded)) {
                throw new Error("The bill logo did not finish loading, so the bill was not printed.");
            }
            await new Promise((resolve) => setTimeout(resolve, 400));
            const body = document.body;
            const documentElement = document.documentElement;
            if (!body || (!body.innerText.trim() && ![...document.images].some((image) => image.naturalWidth > 0))) {
                throw new Error("This bill has no printable text or logo.");
            }
            const documentScrollHeight = documentElement.scrollHeight > window.innerHeight
                ? documentElement.scrollHeight
                : 0;
            return Math.ceil(Math.max(
                body.getBoundingClientRect().height,
                body.scrollHeight,
                documentScrollHeight,
            ));
        })()`);
        if (!Number.isFinite(pageHeightPx) || pageHeightPx <= 0) {
            throw new Error("Could not measure the bill. It was not printed.");
        }
        printWindow.setContentSize(
            Math.round((widthMm / 25.4) * 96),
            Math.max(pageHeightPx, 300),
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
        const proof = await printWindow.webContents.capturePage();
        if (proof.isEmpty()) throw new Error("Could not save the bill picture, so it was not sent to the printer.");
        saveWindowsPrintProof(layoutDestination, proof);
        const pageWidthMicrons = widthMm * 1000;
        const pageHeightMicrons = Math.max(30000, Math.ceil((pageHeightPx * 25400) / 96) + 2000);
        console.info(`Printing ${destination} bill to "${deviceName}": measured ${pageHeightPx}px; page ${pageWidthMicrons}x${pageHeightMicrons} microns.`);
        const printOptions = {
            silent: true,
            deviceName,
            pageSize: { width: pageWidthMicrons, height: pageHeightMicrons },
            margins: { marginType: "none" },
        };
        return await new Promise((resolve, reject) => {
            printWindow.webContents.print(printOptions, (success, failureReason) => {
                if (!success) {
                    appendPrinterLog(`WINDOWS_DRIVER printer="${deviceName}" pageWidthMicrons=${pageWidthMicrons} pageHeightMicrons=${pageHeightMicrons} status=failed reason=${failureReason || "unknown"}`);
                    reject(new Error(failureReason || `Could not print to "${deviceName}". Check the printer and its paper-size settings.`));
                    return;
                }
                appendPrinterLog(`WINDOWS_DRIVER printer="${deviceName}" pageWidthMicrons=${pageWidthMicrons} pageHeightMicrons=${pageHeightMicrons} status=success`);
                resolve({ printer: deviceName });
            });
        });
    } finally {
        if (!printWindow.isDestroyed()) printWindow.close();
    }
};

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerEnabled(false);
    app.setName("Tyep");
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.autoDownload = false;
    autoUpdater.on("checking-for-update", () => {
        lastUpdateCheckAt = new Date().toISOString();
        sendUpdateStatus("checking");
    });
    autoUpdater.on("update-available", (info) => {
        updateReady = false;
        updateAvailableVersion = info?.version || "";
        updateReleaseNotes = typeof info?.releaseNotes === "string" ? info.releaseNotes : "";
        sendUpdateStatus("available", { version: updateAvailableVersion, releaseNotes: updateReleaseNotes });
    });
    autoUpdater.on("update-not-available", (info) => {
        updateReady = false;
        updateAvailableVersion = "";
        sendUpdateStatus("up-to-date", { version: info?.version || app.getVersion() });
    });
    autoUpdater.on("download-progress", (progress) => {
        sendUpdateStatus("downloading", { percent: Number(progress?.percent || 0) });
    });
    autoUpdater.on("error", (error) => {
        logUpdaterError(error);
        sendUpdateStatus("error", { reason: error?.message || "Update check failed." });
    });
    autoUpdater.on("update-downloaded", (info) => {
        updateReady = true;
        updateAvailableVersion = info?.version || updateAvailableVersion;
        console.info(`Tyep update ${info.version} is ready to install.`);
        sendUpdateStatus("downloaded", { version: updateAvailableVersion });
        if (posWindow && !posWindow.isDestroyed()) posWindow.webContents.send("tyep:update-ready");
    });
    if (process.platform === "darwin" && app.dock) {
        const iconPath = path.join(app.getAppPath(), "build", "app-icon.png");
        app.dock.setIcon(nativeImage.createFromPath(iconPath));
    }

    ipcMain.handle("tyep:log-renderer-error", (event, details = {}) => {
        if (typeof details !== "object" || details === null || Array.isArray(details)) {
            return { ok: false, error: "Invalid error details.", code: "INVALID_ERROR_DETAILS" };
        }
        logApplicationError(
            String(details.source || "renderer").slice(0, 120),
            new Error(`${String(details.message || "Renderer error").slice(0, 4000)}\n${String(details.stack || "").slice(0, 12000)}\nRenderer: ${event.senderFrame?.url || "unknown"}`),
        );
        return { ok: true };
    });
    ipcMain.handle("tyep:read-clipboard-text", () => clipboard.readText());
    ipcMain.handle("tyep:authenticate", (event, { username, password }) => {
        const account = readUsers().find((candidate) => candidate.username === username && passwordMatches(password, candidate));
        if (!account) {
            authenticatedUsers.delete(event.sender.id);
            return null;
        }
        authenticatedUsers.set(event.sender.id, { username: account.username, role: account.role });
        event.sender.once("destroyed", () => authenticatedUsers.delete(event.sender.id));
        return { name: account.name, username: account.username, role: account.role };
    });
    ipcMain.handle("tyep:get-account-setup-status", () => getAccountSetupStatus());
    ipcMain.handle("tyep:create-initial-admin", createInitialAdmin);
    ipcMain.handle("tyep:get-app-version", () => app.getVersion());
    ipcMain.handle("tyep:get-app-info", () => ({
        appName: app.name || "Tyep",
        appVersion: app.getVersion(),
        electronVersion: process.versions.electron,
        chromeVersion: process.versions.chrome,
        nodeVersion: process.versions.node,
        platform: process.platform,
        arch: process.arch,
        buildDate: null,
        commit: process.env.TYEP_BUILD_COMMIT || null,
        syncMode: readSyncSettings().enabled ? readSyncSettings().mode : "standalone",
        userDataPath: app.getPath("userData"),
        databaseSchemaVersion: 1,
        packaged: app.isPackaged,
    }));
    ipcMain.handle("tyep:get-update-state", () => ({
        ready: updateReady,
        status: updateStatus,
        version: updateAvailableVersion,
        releaseNotes: updateReleaseNotes,
        lastCheckedAt: lastUpdateCheckAt,
    }));
    ipcMain.handle("tyep:check-for-updates", async () => {
        if (!app.isPackaged || process.platform !== "win32") {
            return { supported: false, status: "unpackaged" };
        }
        try {
            await autoUpdater.checkForUpdates();
            return { supported: true, status: updateStatus };
        } catch (error) {
            logUpdaterError(error);
            sendUpdateStatus("error", { reason: error?.message || "Update check failed." });
            throw error;
        }
    });
    ipcMain.handle("tyep:download-update", async () => {
        if (!app.isPackaged || process.platform !== "win32") {
            throw new Error("Updates only work in the installed Windows app.");
        }
        try {
            await autoUpdater.downloadUpdate();
            return { started: true };
        } catch (error) {
            logUpdaterError(error);
            sendUpdateStatus("error", { reason: error?.message || "Update download failed." });
            throw error;
        }
    });
    ipcMain.handle("tyep:install-update", () => {
        if (!updateReady) throw new Error("No downloaded update is waiting to install.");
        try {
            autoUpdater.quitAndInstall(false, true);
            updateReady = false;
        } catch (error) {
            logUpdaterError(error);
            throw error;
        }
    });
    ipcMain.handle("tyep:sign-out", (event) => authenticatedUsers.delete(event.sender.id));
    ipcMain.handle("tyep:get-users", (event) => {
        const currentUser = requireAuthenticatedUser(event, ["Admin", "Manager", "Assistant Manager"]);
        return readUsers().filter((user) => canManageUserTarget(currentUser, user)).map((user) => publicUser(user));
    });
    ipcMain.handle("tyep:get-login-users", (event) => {
        const currentUser = requireAuthenticatedUser(event);
        return readUsers()
            .filter((user) => currentUser.role !== "Manager" || user.role !== "Admin")
            .map((user) => publicUser(user));
    });
    ipcMain.handle("tyep:get-staff-users", (event) => {
        const currentUser = requireAuthenticatedUser(event, ["Admin", "Manager"]);
        return readUsers()
            .filter((user) => user.name && user.username
                && (currentUser.role !== "Manager" || user.role !== "Admin"))
            .map((user) => publicUser(user, true));
    });
    ipcMain.handle("tyep:get-my-account", (event) => {
        const currentUser = requireAuthenticatedUser(event);
        const account = readUsers().find((user) => user.username === currentUser.username);
        if (!account) throw new Error("Could not find your POS account.");
        return publicUser(account, true);
    });
    ipcMain.handle("tyep:update-my-account", (event, changes) => {
        const currentUser = requireAuthenticatedUser(event);
        if (readSyncSettings().mode === "client") {
            throw new Error("Update your profile on the sync host. Changes will be available on this device after it reconnects.");
        }
        if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
            throw new Error("Account details are invalid.");
        }
        const name = typeof changes.name === "string" ? changes.name.trim() : "";
        if (!name || name.length > 120) throw new Error("Name is required and must be 120 characters or fewer.");
        const staffProfile = normalizeStaffProfile(changes.staffProfile);
        if (changes.password !== undefined
            && (typeof changes.password !== "string" || changes.password.length > 256)) {
            throw new Error("Password must be 256 characters or fewer.");
        }
        const users = readUsers();
        const accountIndex = users.findIndex((user) => user.username === currentUser.username);
        if (accountIndex < 0) throw new Error("Could not find your POS account.");
        users[accountIndex] = {
            ...users[accountIndex],
            name,
            staffProfile,
            ...(changes.password ? { password: changes.password } : {}),
        };
        writeUsers(users);
        broadcastSyncState();
        return publicUser(users[accountIndex], true);
    });
    ipcMain.handle("tyep:get-shop-staff", (event) => {
        requireAuthenticatedUser(event, ["Admin", "Manager"]);
        return readShopStaff();
    });
    ipcMain.handle("tyep:set-shop-staff", (event, staff) => {
        requireAuthenticatedUser(event, ["Admin"]);
        if (readSyncSettings().mode === "client") {
            throw new Error("Manage shop staff on the sync host. Changes will be available on this device after it reconnects.");
        }
        if (!Array.isArray(staff)) throw new Error("Shop staff must be a list.");
        const normalized = staff.map((member) => normalizeShopStaff(member));
        if (new Set(normalized.map((member) => member.id)).size !== normalized.length) {
            throw new Error("Shop staff IDs must be unique.");
        }
        writeShopStaff(normalized);
        broadcastSyncState();
        return normalized;
    });
    ipcMain.handle("tyep:set-users", setManagedUsers);
    ipcMain.handle("tyep:print-order", printOrder);
    ipcMain.handle("tyep:get-performance-settings", () => readPerformanceSettings(app.getPath("userData")));
    ipcMain.handle("tyep:set-performance-settings", (_event, settings) => (
        writePerformanceSettings(app.getPath("userData"), settings)
    ));
    ipcMain.handle("tyep:get-printers", async (event) => {
        if (process.env.CI === "true" && process.env.TYEP_FAKE_PRINTERS === "1") {
            return [
                { name: "Tyep Fake Cashier", status: 0 },
                { name: "Tyep Fake Kitchen", status: 0 },
            ];
        }
        try {
            return await event.sender.getPrintersAsync();
        } catch {
            return [];
        }
    });
    ipcMain.handle("tyep:get-printer-settings", () => {
        const saved = readPrinterSettings();
        return { kitchen: saved.kitchen, cashier: saved.cashier, dotsPerLine: saved.dotsPerLine, printDarkness: saved.printDarkness, logoDarkness: saved.logoDarkness, receiptOptions: saved.receiptOptions, billTemplates: saved.billTemplates, selectedBillTemplateId: saved.selectedBillTemplateId, selectedBillTemplateIds: saved.selectedBillTemplateIds, printCashierToKitchen: saved.printCashierToKitchen, printMethod: saved.printMethod };
    });
    ipcMain.handle("tyep:open-last-print-picture", async () => {
        const directory = path.join(app.getPath("userData"), "print-captures");
        if (!fs.existsSync(directory)) throw new Error("No saved bill picture is available yet. Print a bill first.");
        const latest = fs.readdirSync(directory, { withFileTypes: true })
            .filter((entry) => entry.isFile() && (entry.name.endsWith("-sent.png") || entry.name.endsWith("-windows-driver.png")))
            .map((entry) => path.join(directory, entry.name))
            .sort((left, right) => fs.statSync(right).mtimeMs - fs.statSync(left).mtimeMs)[0];
        if (!latest) throw new Error("No saved bill picture is available yet. Print a bill first.");
        const error = await shell.openPath(latest);
        if (error) throw new Error(`Could not open the saved bill picture. ${error}`);
        return true;
    });
    ipcMain.handle("tyep:set-printer-settings", (event, settings) => {
        const saved = writePrinterSettings({
            kitchen: settings?.kitchen || "",
            cashier: settings?.cashier || "",
            dotsPerLine: settings?.dotsPerLine,
            printDarkness: settings?.printDarkness,
            logoDarkness: settings?.logoDarkness,
            receiptOptions: settings?.receiptOptions || settings?.options || {},
            billTemplates: settings?.billTemplates,
            selectedBillTemplateId: settings?.selectedBillTemplateId,
            selectedBillTemplateIds: settings?.selectedBillTemplateIds,
            printCashierToKitchen: settings?.printCashierToKitchen,
            printMethod: settings?.printMethod,
        });
        if (readSyncSettings().mode !== "client") broadcastSyncState();
        return saved;
    });
    ipcMain.handle("tyep:export-sales-report", async (event, payload = {}) => {
        requireAuthenticatedUser(event, ["Admin"]);
        try {
            const rows = Array.isArray(payload.orders) ? payload.orders : [];
            const overview = [
                ["Metric", "Value"],
                ["Total Revenue", rows.reduce((sum, order) => sum + Number(order.total || 0), 0)],
                ["Total Orders", rows.length],
                ["Average Order Value", rows.length ? rows.reduce((sum, order) => sum + Number(order.total || 0), 0) / rows.length : 0],
            ];
            const sales = [
                ["OrderNumber", "CreatedAt", "OrderType", "Table", "Status", "Total"],
                ...rows.map((order) => [
                    order.orderNumber || "",
                    order.createdAt || "",
                    order.orderType || "Walk-in",
                    order.orderDetails?.tableNumber || order.table || "",
                    order.status || "saved",
                    Number(order.total || 0),
                ]),
            ];
            const buffer = createSalesXlsxBuffer(overview, sales);
            const { canceled, filePath } = await dialog.showSaveDialog({
                title: "Export sales report",
                defaultPath: path.join(app.getPath("downloads"), "tyep-sales-report.xlsx"),
                filters: [{ name: "Excel Workbook", extensions: ["xlsx"] }],
            });

            if (canceled || !filePath) {
                return { ok: false, canceled: true };
            }

            fs.writeFileSync(filePath, buffer);
            return { ok: true, filePath };
        } catch (error) {
            return { ok: false, error: error.message };
        }
    });
    ipcMain.handle("tyep:get-catalog", () => getCatalogFromDb(app));
    ipcMain.handle("tyep:save-catalog", (event, catalog) => {
        const saved = saveCatalogWithRole(event, catalog);
        if (readSyncSettings().mode !== "client") broadcastSyncState();
        return saved;
    });
    ipcMain.handle("tyep:get-tables", () => getTableNamesFromDb(app));
    ipcMain.handle("tyep:save-tables", (event, tables) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const saved = saveTablesToDb(app, tables);
        if (readSyncSettings().mode !== "client") broadcastSyncState();
        return saved;
    });
    ipcMain.handle("tyep:get-orders", () => getOrdersFromDb(app));
    ipcMain.handle("tyep:save-orders", (event, orders) => {
        const settings = readSyncSettings();
        const saved = saveOrdersToDb(app, orders, { positionAsHost: settings.mode !== "client" });
        if (settings.mode !== "client") broadcastSyncState();
        return saved;
    });
    ipcMain.handle("tyep:get-held-orders", () => {
        return isSyncClientMode() ? [] : getHeldOrdersFromDb(app);
    });
    ipcMain.handle("tyep:save-held-orders", (event, heldOrders) => {
        if (isSyncClientMode()) throw new Error("Held orders must be saved on the sync host.");
        const saved = saveHeldOrdersToDb(app, heldOrders);
        broadcastSyncState();
        return saved;
    });
    ipcMain.handle("tyep:get-customers", (event) => {
        const user = requireAuthenticatedUser(event, ["Admin", "Manager", "Assistant Manager"]);
        return getCustomersFromDb(app, { includeFinancial: user.role === "Admin" });
    });
    ipcMain.handle("tyep:get-customer-by-phone", (event, phone) => {
        requireAuthenticatedUser(event, ["Admin", "Manager", "Assistant Manager", "Cashier"]);
        return getCustomerByPhoneFromDb(app, phone);
    });
    ipcMain.handle("tyep:save-customer-notes", (event, { customerId, notes } = {}) => {
        requireAuthenticatedUser(event, ["Admin", "Manager", "Assistant Manager"]);
        if (typeof customerId !== "string" || !customerId.startsWith("phone:")) throw new Error("Invalid customer identifier.");
        if (typeof notes !== "string" || notes.length > 3000) throw new Error("Customer notes must be 3000 characters or fewer.");
        const saved = updateCustomerNotesInDb(app, customerId, notes);
        if (readSyncSettings().mode !== "client") broadcastSyncState();
        return saved;
    });
    ipcMain.handle("tyep:prepare-clean-windows-data", () => prepareCleanWindowsData(app));
    ipcMain.handle("tyep:get-sync-settings", () => readSyncSettings());
    ipcMain.handle("tyep:apply-sync-state", (event, snapshot) => applySyncSnapshot(snapshot));
    ipcMain.handle("tyep:get-sync-status", (event) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const settings = readSyncSettings();
        return {
            enabled: settings.enabled,
            mode: settings.mode,
            hostRunning: Boolean(syncWebSocketServer),
            port: settings.port,
            pendingClients: [...pendingSyncClients.values()].map(({ socket, ...request }) => request),
            approvedClients: readApprovedSyncClients().map(({ tokenHash, ...client }) => ({
                ...client,
                connected: [...syncClientDetails.values()].some((connection) => connection.id === client.id),
            })),
            clients: [...syncClients]
                .filter((socket) => socket.readyState === WebSocket.OPEN)
                .map((socket) => ({
                    ...syncClientDetails.get(socket),
                    bufferedAmount: socket.bufferedAmount,
                })),
        };
    });
    ipcMain.handle("tyep:disconnect-sync-client", (event, clientId) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const socket = [...syncClientDetails.entries()].find(([, details]) => details.id === clientId)?.[0];
        if (!socket || socket.readyState >= WebSocket.CLOSING) return false;
        socket.close(4001, "Disconnected by administrator");
        return true;
    });
    ipcMain.handle("tyep:approve-sync-client", (event, requestId) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const request = pendingSyncClients.get(requestId);
        if (!request || request.socket.readyState !== WebSocket.OPEN) {
            if (request) pendingSyncClients.delete(requestId);
            return false;
        }
        const token = crypto.randomBytes(32).toString("hex");
        const client = {
            id: crypto.randomUUID(),
            name: request.name,
            tokenHash: hashSyncToken(token),
            approvedAt: new Date().toISOString(),
        };
        const clients = readApprovedSyncClients();
        clients.push(client);
        writeApprovedSyncClients(clients);
        pendingSyncClients.delete(requestId);
        request.socket.removeAllListeners("message");
        request.socket.on("message", (raw) => {
            try {
                const payload = JSON.parse(raw.toString());
                applyClientSyncUpdate(payload);
            } catch (error) {
                console.error("Could not process approved client POS data:", error);
            }
        });
        const details = {
            id: client.id,
            name: client.name,
            address: request.address,
            connectedAt: new Date().toISOString(),
        };
        syncClients.add(request.socket);
        syncClientDetails.set(request.socket, details);
        sendSyncMessage(request.socket, { type: "sync-authorized", clientId: client.id, token });
        sendSyncSnapshot(request.socket);
        return true;
    });
    ipcMain.handle("tyep:reject-sync-client", (event, requestId) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const request = pendingSyncClients.get(requestId);
        if (!request) return false;
        pendingSyncClients.delete(requestId);
        request.socket.close(4003, "Connection request rejected by host");
        return true;
    });
    ipcMain.handle("tyep:revoke-sync-client", (event, clientId) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const clients = readApprovedSyncClients();
        const remainingClients = clients.filter((client) => client.id !== clientId);
        if (remainingClients.length === clients.length) return false;
        writeApprovedSyncClients(remainingClients);
        for (const [socket, details] of syncClientDetails.entries()) {
            if (details.id === clientId) socket.close(4003, "Access revoked by host");
        }
        return true;
    });
    ipcMain.handle("tyep:set-sync-settings", (event, settings) => {
        requireAuthenticatedUser(event, ["Admin"]);
        const previous = readSyncSettings();
        const next = writeSyncSettings(settings || {});
        if (syncWebSocketServer && (!next.enabled || next.mode !== "host" || Number(previous.port) !== Number(next.port))) {
            stopSyncServer();
        }
        if (next.enabled && next.mode === "host") startSyncServer();
        return next;
    });
    ipcMain.handle("tyep:sync-orders", (event, orders) => {
        const nextOrders = Array.isArray(orders) ? orders : [];
        const settings = readSyncSettings();

        if (settings.mode === "host") {
            const savedOrders = saveOrdersToDb(app, nextOrders);
            broadcastOrdersToClients(savedOrders);
            return savedOrders;
        }

        if (settings.mode === "client" && settings.enabled && settings.host) {
            return nextOrders;
        }

        return nextOrders;
    });
    initializeDatabase(app);
    const savedSyncSettings = readSyncSettings();
    if (savedSyncSettings.enabled && savedSyncSettings.mode === "host") startSyncServer();
    createWindow();
    if (app.isPackaged && process.platform === "win32") {
        setTimeout(() => {
            autoUpdater.checkForUpdates().catch(logUpdaterError);
        }, 10000);
    }
    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});