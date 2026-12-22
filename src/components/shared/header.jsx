import React, { useEffect, useMemo, useRef, useState } from "react";
import { FaSearch } from "react-icons/fa";
import { FaUserCircle } from "react-icons/fa";
import { FaSignOutAlt } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { getCurrentUser, getLoginUsers, getMyAccount, signOut } from "../../utils/auth";
import { readCatalogAsync } from "../../utils/catalog";
import ThemeToggle from "./themeToggle";
const logo = `${import.meta.env.BASE_URL}Logo.png`;
const Header = () => {
    const navigate = useNavigate();
    const user = getCurrentUser();
    const containerRef = useRef(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [catalog, setCatalog] = useState({ menuItems: [], categories: [] });
    const [users, setUsers] = useState([]);
    const [profilePhoto, setProfilePhoto] = useState("");

    useEffect(() => {
        let active = true;
        const refreshProfile = async () => {
            try {
                const account = await getMyAccount();
                if (active) setProfilePhoto(account.staffProfile?.photo || "");
            } catch (error) {
                console.error("Could not load profile photo:", error);
            }
        };
        void refreshProfile();
        window.addEventListener("tyep-my-account-updated", refreshProfile);
        return () => {
            active = false;
            window.removeEventListener("tyep-my-account-updated", refreshProfile);
        };
    }, []);

    useEffect(() => {
        const refreshSearchData = async () => {
            const nextCatalog = await readCatalogAsync();
            setCatalog(nextCatalog || { menuItems: [], categories: [] });
            try {
                setUsers(await getLoginUsers());
            } catch (error) {
                console.error("Could not load accounts for global search:", error);
                setUsers([]);
            }
        };

        void refreshSearchData();
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (!containerRef.current?.contains(event.target)) {
                setIsProfileOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const searchResults = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return [];

        const baseRoutes = [
            { label: "Home", path: "/", section: "Navigate" },
            { label: "New Order", path: "/new-order", section: "Navigate" },
            { label: "Tables", path: "/Tables", section: "Navigate" },
            { label: "Orders", path: "/Orders", section: "Navigate" },
            { label: "Inventory", path: "/inventory", section: "Navigate" },
            { label: "More Settings", path: "/more-settings", section: "Navigate" },
            { label: "Printer Settings", path: "/settings", section: "Settings" },
            ...(user?.role === "Admin" ? [{ label: "Network Sync", path: "/network-sync", section: "Settings" }] : []),
            { label: "Bill Printing Preferences", path: "/bill-printing-preferences", section: "Settings" },
            ...(["Admin", "Manager", "Assistant Manager"].includes(user?.role) ? [
                { label: "Developer Mode", path: "/developer", section: "Navigate" },
            ] : []),
            ...(["Admin", "Manager", "Assistant Manager"].includes(user?.role) ? [
                { label: "All Orders", path: "/all-orders", section: "Navigate" },
                { label: "Customers", path: "/customers", section: "Navigate" },
            ] : []),
            ...(user?.role === "Admin" ? [
                { label: "Admin Settings", path: "/admin-settings", section: "Navigate" },
            ] : []),
        ];

        const routes = baseRoutes.filter((route) => route.label.toLowerCase().includes(query) || route.section.toLowerCase().includes(query));

        const userResults = (users || []).filter((account) => {
            return `${account.name} ${account.username} ${account.role}`.toLowerCase().includes(query);
        }).map((account) => ({ label: `${account.name} (${account.role})`, path: "/Auth", section: "Users", user: account }));

        const menuResults = (catalog.menuItems || []).filter((item) => {
            return item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query) || String(item.code).toLowerCase().includes(query);
        }).map((item) => ({ label: `${item.name} · ${item.category}`, path: "/new-order", section: "Menu", item }));

        return [...routes, ...userResults, ...menuResults].slice(0, 10);
    }, [catalog, searchQuery, users, user?.role]);

    const handleSignOut = () => {
        signOut();
        setIsProfileOpen(false);
        navigate("/Auth", { replace: true });
    };

    const handleResultClick = (result) => {
        setSearchQuery("");
        if (result.path) {
            if (result.user) {
                signOut();
                navigate(result.path, { state: { from: "/", selectedUsername: result.user.username } });
                return;
            }
            if (result.item) {
                navigate(result.path, { state: { from: "/", selectedMenuItem: result.item } });
                return;
            }
            navigate(result.path);
        }
    };

    return(
       <header ref={containerRef} className="relative flex flex-col gap-3 bg-surface-contrast px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 sm:justify-start">
            <div className="flex items-center gap-2">
                <img src={logo} className="h-auto w-14" alt="Tyep logo" />
            </div>
        </div>

        <div className="relative w-full sm:max-w-[520px]">
            <div className="flex items-center gap-3 rounded-[15px] border border-border-soft bg-surface-0 px-3 py-2 shadow-inner shadow-black/20 sm:gap-4 sm:px-5">
                <FaSearch className="text-sm text-text-1 sm:text-base" />
                <input
                    id="global-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search everything..."
                    className="w-full bg-transparent text-sm text-text-1 outline-none placeholder:text-subtle sm:text-base"
                    aria-label="Global search"
                />
            </div>
            {searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-[calc(100%+10px)] z-40 rounded-[18px] border border-border-soft bg-surface-0 p-2 shadow-2xl">
                    {searchResults.length === 0 ? (
                        <div className="px-3 py-3 text-sm text-text-3">No matches found</div>
                    ) : (
                        searchResults.map((result, index) => (
                            <button key={`${result.section}-${result.label}-${index}`} type="button" onClick={() => handleResultClick(result)} className="flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left transition-colors hover:bg-surface-1">
                                <div>
                                    <div className="text-sm font-medium text-text-1">{result.label}</div>
                                    <div className="text-[10px] uppercase tracking-[0.14em] text-text-3">{result.section}</div>
                                </div>
                                {result.user && <span className="rounded-full bg-surface-1 px-2 py-1 text-[10px] text-text-2">{result.user.role}</span>}
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>

        <div className="flex items-center justify-end sm:justify-center">
            <div className="relative w-full sm:w-auto">
                <div role="button" tabIndex={0} onClick={() => setIsProfileOpen((value) => !value)} onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setIsProfileOpen((value) => !value);
                    }
                }} className="flex cursor-pointer items-center gap-3 rounded-full px-2 py-1 text-left transition-colors hover:bg-surface-1" aria-label="Open account menu">
                    {profilePhoto
                        ? <img src={profilePhoto} alt="" className="size-9 rounded-full object-cover sm:size-10" />
                        : <FaUserCircle className="text-3xl text-text-1 sm:text-4xl" />}
                    <div className="flex min-w-0 flex-col items-start">
                        <h1 className="max-w-[140px] truncate text-sm font-semibold text-text-1 sm:max-w-none sm:text-base">{user?.name}</h1>
                        <p className="text-[10px] font-medium text-text-3 sm:text-xs">{user?.role}</p>
                    </div>
                </div>
                {isProfileOpen && (
                    <div className="absolute right-0 top-[calc(100%+12px)] z-50 w-[min(18rem,calc(100vw-2rem))] rounded-[18px] border border-border-soft bg-surface-0 p-4 shadow-2xl">
                        <div className="mb-4 flex items-center gap-3 rounded-[12px] bg-surface-1 p-3">
                            {profilePhoto
                                ? <img src={profilePhoto} alt="" className="size-10 rounded-full object-cover" />
                                : <FaUserCircle className="text-2xl text-text-2" />}
                            <div>
                                <div className="font-semibold text-text-1">{user?.name}</div>
                                <div className="text-xs text-text-3">{user?.role}</div>
                            </div>
                        </div>
                        <button type="button" onClick={() => {
                            setIsProfileOpen(false);
                            navigate("/my-account", { state: { from: "/" } });
                        }} className="mb-3 flex w-full items-center gap-2 rounded-[12px] border border-border px-3 py-2 text-sm text-text-1 hover:bg-surface-1">
                            <FaUserCircle />
                            My Account
                        </button>
                        <div className="mb-3 flex items-center justify-between rounded-[12px] border border-border bg-surface-0 px-3 py-2">
                            <span className="text-sm text-text-3">Dark mode</span>
                            <ThemeToggle />
                        </div>
                        <button type="button" onClick={handleSignOut} className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-accent px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent-hover">
                            <FaSignOutAlt />
                            Logout
                        </button>
                    </div>
                )}
            </div>
        </div>
       </header>
    )
}

export default Header