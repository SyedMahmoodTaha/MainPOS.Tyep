import { useEffect, useState } from "react";
import { FaLock, FaUser } from "react-icons/fa6";
import { useLocation, useNavigate } from "react-router-dom";
import { createInitialAdmin, getAccountSetupStatus, signIn } from "../utils/auth";
import { recordFirstInteractive } from "../utils/devPerfProbe";

const logo = `${import.meta.env.BASE_URL}Logo.png`;

const Auth = () => {
    const navigate= useNavigate();
    const location = useLocation();
    const [setupStatus, setSetupStatus] = useState(null);
    const [name, setName] = useState("");
    const [username, setUsername] = useState(location.state?.selectedUsername || "");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        let active = true;
        const refreshSetupStatus = async () => {
            try {
                const status = await getAccountSetupStatus();
                if (active) {
                    setSetupStatus(status);
                    if (status?.needsSetup === true && status?.isSyncClient !== true) {
                        navigate("/business-profile", { replace: true, state: { from: location.pathname } });
                    }
                }
            } catch (setupError) {
                if (active) setError(`Could not check account setup: ${setupError.message}`);
            }
        };
        void refreshSetupStatus();
        const stopListening = window.tyepDesktop?.onSyncState?.(() => void refreshSetupStatus());
        window.addEventListener("tyep-sync-state-applied", refreshSetupStatus);
        return () => {
            active = false;
            stopListening?.();
            window.removeEventListener("tyep-sync-state-applied", refreshSetupStatus);
        };
    }, []);

    useEffect(() => {
        if (setupStatus !== null) recordFirstInteractive();
    }, [setupStatus]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        try {
            if (!await signIn(username.trim(), password)) {
                setError("Incorrect username or password");
                return;
            }
            navigate(location.state?.from || "/", { replace: true });
        } catch (signInError) {
            setError(`Could not sign in: ${signInError.message}`);
        }
    };

    const handleCreateAdmin = async (event) => {
        event.preventDefault();
        setError("");
        if (password !== confirmPassword) {
            setError("The passwords do not match");
            return;
        }
        setIsSaving(true);
        try {
            await createInitialAdmin({ name, username, password });
            navigate(location.state?.from || "/", { replace: true });
        } catch (setupError) {
            setError(setupError.message);
            try {
                const status = await getAccountSetupStatus();
                setSetupStatus(status);
            } catch (statusError) {
                setError(`${setupError.message} Could not refresh account status: ${statusError.message}`);
            }
        } finally {
            setIsSaving(false);
        }
    };

    const needsAdminSetup = setupStatus?.needsSetup === true;
    const waitingForHost = needsAdminSetup && setupStatus?.isSyncClient === true;

    return (
        <main className="flex min-h-screen items-center justify-center bg-surface-0 px-4 py-8 text-text-1">
            <section className="w-full max-w-md rounded-[24px] bg-surface-1 p-6 shadow-2xl sm:p-8">
                <div className="mb-8 text-center">
                    <img src={logo} alt="Tyep logo" className="mx-auto mb-4 h-auto w-44 max-w-full" />
                    <h1 className="mt-2 text-3xl font-semibold">{setupStatus === null ? "Checking account..." : needsAdminSetup ? "Set up Tyep POS" : "Sign in"}</h1>
                </div>
                {waitingForHost ? (
                    <p className="text-center text-sm text-text-3">This PC is set as the sync client. Create the first Admin account on the host PC; this PC will receive it after it connects.</p>
                ) : needsAdminSetup ? (
                    <form onSubmit={handleCreateAdmin} className="grid gap-4">
                        <p className="text-sm text-text-3">Create your own Admin account. Choose a private password with at least 8 characters.</p>
                        <label className="grid gap-2 text-sm font-medium text-text-3">Your name<input required maxLength={120} autoFocus value={name} onChange={(event) => { setName(event.target.value); setError(""); }} className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none" autoComplete="name" /></label>
                        <label className="grid gap-2 text-sm font-medium text-text-3">Admin username<span className="flex items-center gap-3 rounded-[12px] border border-border bg-surface-0 px-3 py-3 focus-within:border-border-accent"><FaUser className="text-subtle" /><input required maxLength={120} value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-text-1 outline-none" autoComplete="username" /></span></label>
                        <label className="grid gap-2 text-sm font-medium text-text-3">Password<span className="flex items-center gap-3 rounded-[12px] border border-border bg-surface-0 px-3 py-3 focus-within:border-border-accent"><FaLock className="text-subtle" /><input required minLength={8} maxLength={256} type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-text-1 outline-none" autoComplete="new-password" /></span></label>
                        <label className="grid gap-2 text-sm font-medium text-text-3">Confirm password<input required minLength={8} maxLength={256} type="password" value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(""); }} className="rounded-[12px] border border-border bg-surface-0 px-3 py-3 text-text-1 outline-none" autoComplete="new-password" /></label>
                        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
                        <button type="submit" disabled={isSaving} className="mt-2 rounded-[12px] bg-accent px-5 py-3 font-semibold text-ink transition-colors hover:bg-accent-hover disabled:opacity-50">{isSaving ? "Creating account..." : "Create Admin account"}</button>
                    </form>
                ) : setupStatus ? (
                    <form onSubmit={handleSubmit} className="grid gap-4">
                        <label className="grid gap-2 text-sm font-medium text-text-3">
                            Username
                            <span className="flex items-center gap-3 rounded-[12px] border border-border bg-surface-0 px-3 py-3 focus-within:border-border-accent">
                                <FaUser className="text-subtle" />
                                <input required autoFocus value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-text-1 outline-none" autoComplete="username" />
                            </span>
                        </label>
                        <label className="grid gap-2 text-sm font-medium text-text-3">
                            Password
                            <span className="flex items-center gap-3 rounded-[12px] border border-border bg-surface-0 px-3 py-3 focus-within:border-border-accent">
                                <FaLock className="text-subtle" />
                                <input required type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-text-1 outline-none" autoComplete="current-password" />
                            </span>
                        </label>
                        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
                        <button type="submit" className="mt-2 rounded-[12px] bg-accent px-5 py-3 font-semibold text-ink transition-colors hover:bg-accent-hover">Sign in</button>
                    </form>
                ) : error ? (
                    <p className="text-sm text-danger" role="alert">{error}</p>
                ) : null}
            </section>
        </main>
    );
};

export default Auth