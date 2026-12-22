import { useEffect, useState } from "react";
import { FaArrowLeft, FaCamera, FaUser } from "react-icons/fa6";
import { Link, useLocation } from "react-router-dom";
import { getCurrentUser, getMyAccount, updateMyAccount } from "../utils/auth";
import { readBusinessProfile, saveBusinessProfile } from "../utils/businessProfile";
import LoadingSkeleton from "../components/shared/LoadingSkeleton";

const emptyProfile = { photo: "", phone: "", address: "", email: "", emergencyContact: "", notes: "" };

const MyAccount = () => {
    const location = useLocation();
    const user = getCurrentUser();
    const backPath = location.state?.from || "/";
    const [account, setAccount] = useState(null);
    const [draft, setDraft] = useState({ name: user?.name || "", staffProfile: emptyProfile, password: "" });
    const [message, setMessage] = useState("");
    const [businessProfileMessage, setBusinessProfileMessage] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        let active = true;
        getMyAccount()
            .then((result) => {
                if (!active) return;
                setAccount(result);
                setDraft({
                    name: result.name || "",
                    staffProfile: { ...emptyProfile, ...result.staffProfile },
                    password: "",
                });
            })
            .catch((error) => {
                console.error("Could not load your account:", error);
                if (active) setMessage(`Could not load your account: ${error.message}. Refresh this page to try again.`);
            })
            .finally(() => {
                if (active) setIsLoading(false);
            });
        return () => { active = false; };
    }, []);

    const updateProfileField = (field, value) => {
        setDraft((current) => ({
            ...current,
            staffProfile: { ...current.staffProfile, [field]: value },
        }));
    };

    const setPhoto = (file) => {
        if (!file) return;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1_000_000) {
            setMessage("Choose a PNG, JPEG, or WebP photo smaller than 1 MB.");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => updateProfileField("photo", String(reader.result || ""));
        reader.onerror = () => setMessage("Could not read the selected photo.");
        reader.readAsDataURL(file);
    };

    const saveAccount = async (event) => {
        event.preventDefault();
        setIsSaving(true);
        setMessage("");
        try {
            const updated = await updateMyAccount({
                name: draft.name,
                staffProfile: draft.staffProfile,
                ...(draft.password ? { password: draft.password } : {}),
            });
            setAccount(updated);
            setDraft({
                name: updated.name,
                staffProfile: { ...emptyProfile, ...updated.staffProfile },
                password: "",
            });
            setMessage("Account details saved.");
        } catch (error) {
            setMessage(`Could not save account details: ${error.message}. Try saving again.`);
        } finally {
            setIsSaving(false);
        }
    };

    const exportBusinessProfile = () => {
        try {
            const blob = new Blob([JSON.stringify(readBusinessProfile() || {}, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "tyep-business-profile.json";
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            setBusinessProfileMessage("Business profile exported.");
        } catch (error) {
            setBusinessProfileMessage(`Could not export the business profile: ${error.message}`);
        }
    };

    const importBusinessProfile = (event) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            try {
                const imported = JSON.parse(String(reader.result || ""));
                if (!imported || typeof imported !== "object" || Array.isArray(imported)) {
                    throw new Error("The profile file must contain a JSON object.");
                }
                delete imported.adminPassword;
                delete imported.quickPin;
                delete imported.password;
                delete imported.passwords;
                saveBusinessProfile(imported);
                setBusinessProfileMessage("Business profile imported.");
            } catch (error) {
                setBusinessProfileMessage(`Could not import the business profile: ${error.message}`);
            }
        };
        reader.onerror = () => setBusinessProfileMessage("Could not read the selected business profile file.");
        reader.readAsText(file);
    };

    return (
        <main className="min-h-screen bg-surface-0 px-4 py-6 text-text-1 sm:px-6">
            <div className="mx-auto max-w-3xl">
                <header className="mb-8 flex items-center gap-4">
                    <Link to={backPath} className="rounded-full p-3 text-text-2 hover:bg-accent hover:text-ink" aria-label="Back">
                        <FaArrowLeft />
                    </Link>
                    <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-text-3">Account settings</p>
                        <h1 className="text-3xl font-semibold">My Account</h1>
                    </div>
                </header>

                {isLoading ? <LoadingSkeleton label="Loading account" rows={5} /> : account && (
                    <form onSubmit={saveAccount} className="rounded-[20px] bg-surface-1 p-5 sm:p-7">
                        <div className="mb-6 flex flex-wrap items-center gap-4">
                            {draft.staffProfile.photo
                                ? <img src={draft.staffProfile.photo} alt="Your profile" className="size-20 rounded-full object-cover" />
                                : <span className="flex size-20 items-center justify-center rounded-full bg-surface-2 text-2xl text-text-3"><FaUser /></span>}
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-border-strong px-3 py-2 text-sm text-text-2 hover:bg-surface-2">
                                <FaCamera /> {draft.staffProfile.photo ? "Change photo" : "Add profile photo"}
                                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => setPhoto(event.target.files?.[0])} />
                            </label>
                        </div>

                        <div className="mb-5 grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-1 text-sm text-text-3">Username
                                <input value={account.username} readOnly className="field opacity-70" />
                            </label>
                            <label className="grid gap-1 text-sm text-text-3">Role
                                <input value={account.role} readOnly className="field opacity-70" />
                            </label>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-1 text-sm text-text-3 sm:col-span-2">Full name
                                <input required maxLength="120" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} className="field" />
                            </label>
                            <label className="grid gap-1 text-sm text-text-3">Phone number
                                <input maxLength="50" type="tel" value={draft.staffProfile.phone} onChange={(event) => updateProfileField("phone", event.target.value)} className="field" />
                            </label>
                            <label className="grid gap-1 text-sm text-text-3">Email
                                <input maxLength="254" type="email" value={draft.staffProfile.email} onChange={(event) => updateProfileField("email", event.target.value)} className="field" />
                            </label>
                            <label className="grid gap-1 text-sm text-text-3">Emergency contact
                                <input maxLength="200" value={draft.staffProfile.emergencyContact} onChange={(event) => updateProfileField("emergencyContact", event.target.value)} className="field" />
                            </label>
                            <label className="grid gap-1 text-sm text-text-3 sm:col-span-2">Address
                                <textarea rows="3" maxLength="500" value={draft.staffProfile.address} onChange={(event) => updateProfileField("address", event.target.value)} className="field resize-y" />
                            </label>
                            <label className="grid gap-1 text-sm text-text-3 sm:col-span-2">New password (leave blank to keep current)
                                <input type="password" autoComplete="new-password" maxLength="256" value={draft.password} onChange={(event) => setDraft((current) => ({ ...current, password: event.target.value }))} className="field" />
                            </label>
                        </div>
                        <button disabled={isSaving} className="mt-5 rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:opacity-60">
                            {isSaving ? "Saving..." : "Save account"}
                        </button>
                    </form>
                )}
                {!isLoading && account && (
                    <section className="mt-6 rounded-[20px] bg-surface-1 p-5 sm:p-7">
                        <h2 className="text-xl font-semibold">Business profile</h2>
                        <p className="mt-1 text-sm text-text-3">Manage your business details and profile backup.</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Link to="/business-profile" className="min-h-11 rounded-[10px] border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-2">Edit business profile</Link>
                            <button type="button" onClick={exportBusinessProfile} className="min-h-11 rounded-[10px] border border-border px-4 text-sm font-semibold hover:bg-surface-2">Export profile</button>
                            <label className="min-h-11 cursor-pointer rounded-[10px] border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-2">
                                Import profile
                                <input type="file" accept="application/json,.json" className="hidden" onChange={importBusinessProfile} />
                            </label>
                            <Link to="/business-profile" className="min-h-11 rounded-[10px] border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-2">Run setup again</Link>
                        </div>
                        {businessProfileMessage && (
                            <p
                                role={businessProfileMessage.startsWith("Could not") ? "alert" : "status"}
                                className={`mt-4 text-sm ${businessProfileMessage.startsWith("Could not") ? "text-danger" : "text-success-text"}`}
                            >
                                {businessProfileMessage}
                            </p>
                        )}
                    </section>
                )}
                {message && (
                    <p
                        role={message.startsWith("Could not") ? "alert" : "status"}
                        className={`mt-4 rounded-[10px] px-4 py-3 text-sm ${message.startsWith("Could not") ? "border border-border-danger bg-danger-soft text-danger-text" : "bg-surface-1 text-text-2"}`}
                    >
                        {message}
                    </p>
                )}
            </div>
        </main>
    );
};

export default MyAccount;
