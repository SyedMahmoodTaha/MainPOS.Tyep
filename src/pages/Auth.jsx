import { useEffect, useState } from "react";
import { FaLock, FaUser } from "react-icons/fa6";
import { useLocation, useNavigate } from "react-router-dom";
import { createInitialAdmin, getAccountSetupStatus, signIn } from "../utils/auth";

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
                if (active) setSetupStatus(status);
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
        <main className="flex min-h-screen items-center justify-center bg-[#1f1f1f] px-4 py-8 text-[#f5f5f5]">
            <section className="w-full max-w-md rounded-[24px] bg-[#2a2a2a] p-6 shadow-2xl sm:p-8">
                <div className="mb-8 text-center">
                    <img src={logo} alt="Tyep logo" className="mx-auto mb-4 h-auto w-44 max-w-full" />
                    <h1 className="mt-2 text-3xl font-semibold">{setupStatus === null ? "Checking account..." : needsAdminSetup ? "Set up Tyep POS" : "Sign in"}</h1>
                </div>
                {waitingForHost ? (
                    <p className="text-center text-sm text-[#ababab]">This PC is set as the sync client. Create the first Admin account on the host PC; this PC will receive it after it connects.</p>
                ) : needsAdminSetup ? (
                    <form onSubmit={handleCreateAdmin} className="grid gap-4">
                        <p className="text-sm text-[#ababab]">Create your own Admin account. Choose a private password with at least 8 characters.</p>
                        <label className="grid gap-2 text-sm font-medium text-[#ababab]">Your name<input required maxLength={120} autoFocus value={name} onChange={(event) => { setName(event.target.value); setError(""); }} className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none" autoComplete="name" /></label>
                        <label className="grid gap-2 text-sm font-medium text-[#ababab]">Admin username<span className="flex items-center gap-3 rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 focus-within:border-[#d3d3d3]"><FaUser className="text-[#777]" /><input required maxLength={120} value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-[#f5f5f5] outline-none" autoComplete="username" /></span></label>
                        <label className="grid gap-2 text-sm font-medium text-[#ababab]">Password<span className="flex items-center gap-3 rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 focus-within:border-[#d3d3d3]"><FaLock className="text-[#777]" /><input required minLength={8} maxLength={256} type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-[#f5f5f5] outline-none" autoComplete="new-password" /></span></label>
                        <label className="grid gap-2 text-sm font-medium text-[#ababab]">Confirm password<input required minLength={8} maxLength={256} type="password" value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(""); }} className="rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 text-[#f5f5f5] outline-none" autoComplete="new-password" /></label>
                        {error && <p className="text-sm text-[#f08080]" role="alert">{error}</p>}
                        <button type="submit" disabled={isSaving} className="mt-2 rounded-[12px] bg-[#d3d3d3] px-5 py-3 font-semibold text-[#1a1a1a] transition-colors hover:bg-white disabled:opacity-50">{isSaving ? "Creating account..." : "Create Admin account"}</button>
                    </form>
                ) : setupStatus ? (
                    <form onSubmit={handleSubmit} className="grid gap-4">
                        <label className="grid gap-2 text-sm font-medium text-[#ababab]">
                            Username
                            <span className="flex items-center gap-3 rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 focus-within:border-[#d3d3d3]">
                                <FaUser className="text-[#777]" />
                                <input required autoFocus value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-[#f5f5f5] outline-none" autoComplete="username" />
                            </span>
                        </label>
                        <label className="grid gap-2 text-sm font-medium text-[#ababab]">
                            Password
                            <span className="flex items-center gap-3 rounded-[12px] border border-[#444] bg-[#1f1f1f] px-3 py-3 focus-within:border-[#d3d3d3]">
                                <FaLock className="text-[#777]" />
                                <input required type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-[#f5f5f5] outline-none" autoComplete="current-password" />
                            </span>
                        </label>
                        {error && <p className="text-sm text-[#f08080]" role="alert">{error}</p>}
                        <button type="submit" className="mt-2 rounded-[12px] bg-[#d3d3d3] px-5 py-3 font-semibold text-[#1a1a1a] transition-colors hover:bg-white">Sign in</button>
                    </form>
                ) : error ? (
                    <p className="text-sm text-[#f08080]" role="alert">{error}</p>
                ) : null}
            </section>
        </main>
    );
};

export default Auth