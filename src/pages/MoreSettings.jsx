import { FaArrowLeft, FaBolt, FaCircleInfo } from "react-icons/fa6";
import { Link } from "react-router-dom";
import { getCurrentUser } from "../utils/auth";
import { quickActionOptions, readQuickActionIds } from "../utils/quickActions";

const MoreSettings = () => {
    const role = getCurrentUser()?.role;
    const selectedIds = readQuickActionIds();
    const options = quickActionOptions.filter(({ id, roles }) => (
        !selectedIds.includes(id) && (!roles || roles.includes(role))
    ));

    return (
        <main className="min-h-screen bg-surface-0 px-4 py-6 text-text-1 sm:px-6">
            <div className="mx-auto max-w-6xl">
                <div className="mb-8 flex items-center gap-4">
                    <Link to="/" className="rounded-full p-3 text-text-2 transition-colors hover:bg-accent hover:text-ink" aria-label="Back to home">
                        <FaArrowLeft />
                    </Link>
                    <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-text-3">{role || "POS"} options</p>
                        <h1 className="text-3xl font-semibold">More Settings</h1>
                    </div>
                </div>
                <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Link to="/quick-action-settings" state={{ from: "/more-settings" }} className="flex items-start gap-4 rounded-[20px] bg-surface-1 p-5 transition-colors hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-focus">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
                            <FaBolt className="size-5" />
                        </span>
                        <span>
                            <span className="block font-semibold">Quick Action Settings</span>
                            <span className="mt-1 block text-sm text-text-3">Choose shortcuts for the home screen</span>
                        </span>
                    </Link>
                    <Link to="/version" state={{ from: "/more-settings" }} className="flex items-start gap-4 rounded-[20px] bg-surface-1 p-5 transition-colors hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-focus">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
                            <FaCircleInfo className="size-5" />
                        </span>
                        <span>
                            <span className="block font-semibold">Version</span>
                            <span className="mt-1 block text-sm text-text-3">App details and software updates</span>
                        </span>
                    </Link>
                </div>
                <h2 className="mb-3 text-xl font-semibold">More Settings</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {options.map(({ label, description, icon: Icon, path }) => (
                        <Link key={label} to={path} state={{ from: "/more-settings" }} className="flex items-start gap-4 rounded-[20px] bg-surface-1 p-5 transition-colors hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-focus">
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
                                <Icon className="size-5" />
                            </span>
                            <span>
                                <span className="block font-semibold">{label}</span>
                                <span className="mt-1 block text-sm text-text-3">{description}</span>
                            </span>
                        </Link>
                    ))}
                </div>
            </div>
        </main>
    );
};

export default MoreSettings;
