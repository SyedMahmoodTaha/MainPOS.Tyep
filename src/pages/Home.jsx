import { useEffect, useState } from "react";
import { FaArrowRight, FaUtensils } from "react-icons/fa6";
import { Link, useNavigate } from "react-router-dom";
import HomeClock from "../components/shared/HomeClock";
import { getCurrentUser } from "../utils/auth";
import { quickActionOptions, readQuickActionIds } from "../utils/quickActions";
import { recordFirstInteractive } from "../utils/devPerfProbe";
import { dismissBusinessProfileBanner, readBusinessProfile } from "../utils/businessProfile";

const getGreeting = (hour) => {
    if (hour >= 19) return "Night Owl";
    if (hour >= 12) return "Good Afternoon";
    return "Good Morning";
};

const Home = () => {
    const currentUser = getCurrentUser();
    const navigate = useNavigate();
    const [quickActionIds] = useState(readQuickActionIds);
    const [businessProfile, setBusinessProfile] = useState(() => readBusinessProfile());

    useEffect(() => {
        recordFirstInteractive();
    }, []);

    useEffect(() => {
        const handleHomeShortcuts = (event) => {
            if (event.repeat || event.defaultPrevented) return;
            if (event.code === "Space" && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
                event.preventDefault();
                document.getElementById("global-search-input")?.focus();
                return;
            }
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const target = event.target;
            if (target instanceof HTMLElement && (
                target.isContentEditable
                || target.closest("input, textarea, select, button, a, [role='button'], [role='menuitem']")
            )) return;
            const key = event.key.toLowerCase();
            if (key === "t") {
                event.preventDefault();
                navigate("/Tables", { state: { from: "/" } });
            } else if (key === "o") {
                event.preventDefault();
                navigate("/Orders", { state: { from: "/" } });
            } else if (event.code === "Space") {
                event.preventDefault();
                navigate("/new-order");
            }
        };
        window.addEventListener("keydown", handleHomeShortcuts);
        return () => window.removeEventListener("keydown", handleHomeShortcuts);
    }, [navigate]);

    const actions = quickActionOptions.filter(({ id, roles }) => (
        quickActionIds.includes(id) && (!roles || roles.includes(currentUser?.role))
    ));

    return(
    <section className="min-h-[calc(100vh-4rem)] overflow-hidden bg-surface-0 px-6 py-8 text-text-1">
        <div className="mx-auto max-w-6xl">
            {(!businessProfile || !businessProfile.wizardCompleted) && !businessProfile?.bannerDismissed && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border-accent bg-accent/10 px-4 py-3">
                    <p className="text-sm font-semibold">Complete your business profile</p>
                    <div className="flex gap-2">
                        <Link to="/business-profile" className="min-h-11 rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-ink">Complete</Link>
                        <button type="button" onClick={() => { dismissBusinessProfileBanner(); setBusinessProfile((current) => ({ ...(current || {}), bannerDismissed: true })); }} className="min-h-11 rounded-[10px] border border-border px-4 text-sm">Dismiss</button>
                    </div>
                </div>
            )}
            <div className="flex flex-col gap-6 rounded-[24px] bg-surface-1 p-6 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-8">
                <div>
                    <p className="mb-2 text-sm font-medium uppercase tracking-[0.2em] text-text-3">Welcome back, {currentUser?.role || "User"}</p>
                    <h1 className="text-3xl font-semibold sm:text-4xl">{getGreeting(new Date().getHours())}</h1>
                    <p className="mt-2 text-text-3">Ready to serve something delicious?</p>
                </div>
                <HomeClock />
            </div>

            <div className="mt-8">
                <div className="mb-4 flex items-center gap-3">
                    <FaUtensils className="text-text-2" />
                    <h2 className="text-xl font-semibold">Quick Actions</h2>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {actions.length === 0 && <p className="text-sm text-text-3">No quick actions selected. Add some in Quick Action Settings.</p>}
                    {actions.map(({ label, icon: Icon, path }) => {
                        const actionClassName = "quick-action-card flex items-center gap-4 rounded-[20px] bg-surface-1 p-5 text-left transition-[transform,background-color,color] duration-100 hover:bg-surface-2 active:scale-[0.98] active:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
                        const actionContent = <>
                            <span className="quick-action-icon flex size-11 items-center justify-center rounded-full bg-surface-2 text-text-1">
                                <Icon className="size-5" />
                            </span>
                            <span className="font-medium">{label}</span>
                        </>;

                        return path ? (
                            <Link key={label} to={path} state={path === "/Tables" ? { from: "/" } : undefined} className={actionClassName}>{actionContent}</Link>
                        ) : (
                            <button key={label} type="button" className={actionClassName}>{actionContent}</button>
                        );
                    })}
                </div>
                <Link
                    to="/more-settings"
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg py-2 text-sm font-medium text-text-3 transition-colors hover:text-text-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                    <span>More Settings</span>
                    <FaArrowRight className="size-3" aria-hidden="true" />
                </Link>
            </div>
        </div>
       </section>
    )
}

export default Home