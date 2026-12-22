export const AUTH_STORAGE_KEY = "tyep-auth-user";
const USERS_STORAGE_KEY = "tyep-users-v1";
const SHOP_STAFF_STORAGE_KEY = "tyep-shop-staff-v1";

export const getCurrentUser = () => {
    try {
        return JSON.parse(sessionStorage.getItem(AUTH_STORAGE_KEY));
    } catch {
        return null;
    }
};

const readStoredUsers = () => {
    try {
        const users = JSON.parse(localStorage.getItem(USERS_STORAGE_KEY));
        return Array.isArray(users) ? users : [];
    } catch {
        return [];
    }
};

const getAccountRecords = () => readStoredUsers();

const canManageTarget = (currentUser, target) => {
    if (currentUser?.role === "Admin") return true;
    if (currentUser?.role === "Manager") {
        return target.username === currentUser.username || ["Assistant Manager", "Cashier"].includes(target.role);
    }
    return currentUser?.role === "Assistant Manager" && target.username === currentUser.username;
};

const safeUser = ({ name, username, role, originalUsername, staffProfile }) => ({
    name,
    username,
    role,
    memberType: "pos-user",
    originalUsername: originalUsername || username,
    staffProfile: {
        photo: String(staffProfile?.photo || ""),
        phone: String(staffProfile?.phone || ""),
        address: String(staffProfile?.address || ""),
        email: String(staffProfile?.email || ""),
        emergencyContact: String(staffProfile?.emergencyContact || ""),
        notes: String(staffProfile?.notes || ""),
    },
});

export const readUsers = () => getAccountRecords().map(safeUser);

export const saveUsers = (users) => localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));

export const getAccountSetupStatus = async () => {
    if (window.tyepDesktop?.getAccountSetupStatus) return window.tyepDesktop.getAccountSetupStatus();
    const hasUsers = getAccountRecords().length > 0;
    let hasOrders = false;
    try {
        const orders = JSON.parse(localStorage.getItem("tyep-orders-v2"));
        hasOrders = Array.isArray(orders) && orders.length > 0;
    } catch {}
    const hasProfile = Boolean(localStorage.getItem("tyep-business-profile-v1"));
    return { needsSetup: !hasUsers && !hasOrders && !hasProfile, isSyncClient: false };
};

export const createInitialAdmin = async ({ name, username, password }) => {
    const nextName = typeof name === "string" ? name.trim() : "";
    const nextUsername = typeof username === "string" ? username.trim() : "";
    if (!nextName || nextName.length > 120) throw new Error("Enter a name of 120 characters or fewer.");
    if (!nextUsername || nextUsername.length > 120) throw new Error("Enter a username of 120 characters or fewer.");
    if (typeof password !== "string" || password.length < 8 || password.length > 256) {
        throw new Error("Choose a password between 8 and 256 characters long.");
    }

    let account;
    if (window.tyepDesktop?.createInitialAdmin) {
        account = await window.tyepDesktop.createInitialAdmin({
            name: nextName,
            username: nextUsername,
            password,
        });
    } else {
        if (getAccountRecords().length > 0) throw new Error("An account already exists. Sign in with an existing Admin account.");
        account = { name: nextName, username: nextUsername, role: "Admin" };
        saveUsers([{ ...account, password, originalUsername: nextUsername }]);
    }
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
        name: account.name,
        username: account.username,
        role: account.role,
    }));
    return account;
};

export const getStaffUsers = async () => {
    if (window.tyepDesktop?.getStaffUsers) return window.tyepDesktop.getStaffUsers();
    const currentUser = getCurrentUser();
    return getAccountRecords()
        .filter((account) => account.name && account.username
            && (currentUser?.role !== "Manager" || account.role !== "Admin"))
        .map(safeUser);
};

export const getMyAccount = async () => {
    if (window.tyepDesktop?.getMyAccount) return window.tyepDesktop.getMyAccount();
    const currentUser = getCurrentUser();
    const account = getAccountRecords().find((candidate) => candidate.username === currentUser?.username);
    if (!account) throw new Error("Could not find your POS account.");
    return safeUser(account);
};

const normalizeEditableProfile = (profile = {}) => {
    const limits = { phone: 50, address: 500, email: 254, emergencyContact: 200, notes: 2000 };
    const normalized = {};
    for (const [field, maxLength] of Object.entries(limits)) {
        const value = profile[field] ?? "";
        if (typeof value !== "string" || value.length > maxLength) {
            throw new Error(`${field} must be ${maxLength} characters or fewer.`);
        }
        normalized[field] = value.trim();
    }
    const photo = profile.photo ?? "";
    if (typeof photo !== "string" || photo.length > 1_400_000
        || (photo && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo))) {
        throw new Error("Photo must be a PNG, JPEG, or WebP image smaller than 1 MB.");
    }
    normalized.photo = photo;
    return normalized;
};

export const updateMyAccount = async ({ name, staffProfile, password }) => {
    const nextName = typeof name === "string" ? name.trim() : "";
    if (!nextName || nextName.length > 120) throw new Error("Name is required and must be 120 characters or fewer.");
    const nextProfile = normalizeEditableProfile(staffProfile);
    if (password !== undefined && (typeof password !== "string" || password.length > 256)) {
        throw new Error("Password must be 256 characters or fewer.");
    }
    if (window.tyepDesktop?.updateMyAccount) {
        const updated = await window.tyepDesktop.updateMyAccount({
            name: nextName,
            staffProfile: nextProfile,
            ...(password ? { password } : {}),
        });
        sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
            name: updated.name,
            username: updated.username,
            role: updated.role,
        }));
        window.dispatchEvent(new Event("tyep-my-account-updated"));
        return updated;
    }

    const currentUser = getCurrentUser();
    if (!currentUser) throw new Error("Sign in to update your account.");
    const accounts = getAccountRecords();
    const account = accounts.find((candidate) => candidate.username === currentUser.username);
    if (!account) throw new Error("Could not find your POS account.");
    const nextUsers = accounts.map((candidate) => candidate.username === currentUser.username
        ? { ...candidate, name: nextName, staffProfile: nextProfile, ...(password ? { password } : {}) }
        : candidate);
    saveUsers(nextUsers);
    const updated = safeUser(nextUsers.find((candidate) => candidate.username === currentUser.username));
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
        name: updated.name,
        username: updated.username,
        role: updated.role,
    }));
    window.dispatchEvent(new Event("tyep-my-account-updated"));
    return updated;
};

export const getShopStaff = async () => {
    if (window.tyepDesktop?.getShopStaff) return window.tyepDesktop.getShopStaff();
    try {
        const staff = JSON.parse(localStorage.getItem(SHOP_STAFF_STORAGE_KEY) || "[]");
        if (!Array.isArray(staff)) throw new Error("Shop staff data must be a list.");
        return staff;
    } catch (error) {
        throw new Error(`Could not read shop staff: ${error.message}`);
    }
};

export const saveShopStaff = async (staff) => {
    if (window.tyepDesktop?.setShopStaff) return window.tyepDesktop.setShopStaff(staff);
    if (!Array.isArray(staff)) throw new Error("Shop staff must be a list.");
    localStorage.setItem(SHOP_STAFF_STORAGE_KEY, JSON.stringify(staff));
    return staff;
};

export const getManageableUsers = async () => {
    if (window.tyepDesktop) return window.tyepDesktop.getUsers();
    const currentUser = getCurrentUser();
    return getAccountRecords()
        .filter((account) => canManageTarget(currentUser, account))
        .map(safeUser);
};

export const getLoginUsers = async () => {
    if (window.tyepDesktop) return window.tyepDesktop.getLoginUsers();
    const currentUser = getCurrentUser();
    return getAccountRecords()
        .filter((account) => currentUser?.role !== "Manager" || account.role !== "Admin")
        .map(({ name, username, role, originalUsername }) => ({
        name, username, role, originalUsername: originalUsername || username,
    }));
};

const saveUsersInBrowser = (users) => {
    const currentUser = getCurrentUser();
    if (!Array.isArray(users)) throw new Error("Users must be a list");

    const accounts = getAccountRecords();
    if (currentUser?.role === "Admin") {
        const nextUsers = users.map((user) => {
            const originalUsername = user.originalUsername || user.username;
            const existing = accounts.find((account) => account.originalUsername === originalUsername || account.username === originalUsername);
            const password = user.password || existing?.password;
            if (!password) throw new Error(`A password is required for ${user.username}`);
            if (!["Admin", "Manager", "Assistant Manager", "Cashier"].includes(user.role)) {
                throw new Error(`Unsupported POS user role for ${user.username}`);
            }
            return { ...user, password, originalUsername };
        });
        if (!nextUsers.some((user) => user.role === "Admin")) {
            throw new Error("Keep at least one Admin account so you can manage Tyep POS");
        }
        saveUsers(nextUsers);
        return nextUsers;
    }

    const manageable = accounts.filter((account) => canManageTarget(currentUser, account));
    if (users.length !== manageable.length) throw new Error("You cannot add or remove user accounts");
    const submittedUsers = new Map(users.map((user) => [user.originalUsername || user.username, user]));
    if (submittedUsers.size !== manageable.length) throw new Error("The user list contains duplicate accounts");

    let passwordChanged = false;
    const nextAccounts = accounts.map((account) => {
        const originalUsername = account.originalUsername || account.username;
        const submitted = submittedUsers.get(originalUsername);
        if (!submitted) return account;
        if (submitted.name !== account.name || submitted.username !== account.username || submitted.role !== account.role) {
            throw new Error("You can only change passwords for permitted accounts");
        }
        if (submitted.password) {
            passwordChanged = true;
            return { ...account, password: submitted.password };
        }
        return account;
    });
    if (!passwordChanged) throw new Error("Enter a new password");
    saveUsers(nextAccounts);
    return users.map(safeUser);
};

export const saveManageableUsers = async (users) => window.tyepDesktop
    ? window.tyepDesktop.setUsers(users)
    : saveUsersInBrowser(users);

export const signIn = async (username, password) => {
    const account = window.tyepDesktop
        ? await window.tyepDesktop.authenticate({ username, password })
        : getAccountRecords().find((candidate) => candidate.username === username && candidate.password === password);
    if (!account) return null;
    const user = { name: account.name, username: account.username, role: account.role };
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    return user;
};

export const signOut = () => {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    void window.tyepDesktop?.signOut?.();
};
