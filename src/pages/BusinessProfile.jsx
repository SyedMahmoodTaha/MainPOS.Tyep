import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    prefillBusinessProfile,
    readBusinessProfile,
    saveBusinessProfile,
    validateEmail,
    validateFssai,
    validateGstin,
    validatePan,
    validatePhone,
    validatePin,
} from "../utils/businessProfile";
import { createInitialAdmin, getAccountSetupStatus } from "../utils/auth";

const indianStates = ["Andaman and Nicobar Islands","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chandigarh","Chhattisgarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Goa","Gujarat","Haryana","Himachal Pradesh","Jammu and Kashmir","Jharkhand","Karnataka","Kerala","Ladakh","Lakshadweep","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Puducherry","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal"];
const stateCodes = {"Andhra Pradesh":"37","Arunachal Pradesh":"12","Assam":"18","Bihar":"10","Chandigarh":"04","Chhattisgarh":"22","Dadra and Nagar Haveli and Daman and Diu":"26","Delhi":"07","Goa":"30","Gujarat":"24","Haryana":"06","Himachal Pradesh":"02","Jammu and Kashmir":"01","Jharkhand":"20","Karnataka":"29","Kerala":"32","Ladakh":"38","Lakshadweep":"31","Madhya Pradesh":"23","Maharashtra":"27","Manipur":"14","Meghalaya":"17","Mizoram":"15","Nagaland":"13","Odisha":"21","Puducherry":"34","Punjab":"03","Rajasthan":"08","Sikkim":"11","Tamil Nadu":"33","Telangana":"36","Tripura":"16","Uttar Pradesh":"09","Uttarakhand":"05","West Bengal":"19","Andaman and Nicobar Islands":"35"};

const steps = ["Business","Contact and address","Tax and licences","Owner and admin","Operations","Tables and kitchen","Printers","Menu","This computer"];

const Field = ({ label, required, error, children }) => (
    <label className="grid gap-2 text-sm font-medium text-text-2">
        <span>{label}{required && <span className="ml-1 text-danger">*</span>}</span>
        {children}
        {error && <span className="text-xs font-normal text-danger" role="alert">{error}</span>}
    </label>
);

const BusinessProfile = ({ settingsMode = false }) => {
    const navigate = useNavigate();
    const existing = readBusinessProfile();
    const [profile, setProfile] = useState(() => existing || prefillBusinessProfile());
    const [step, setStep] = useState(settingsMode ? 0 : Number(profile.wizardStep || 0));
    const [confirmPassword, setConfirmPassword] = useState("");
    const [adminPassword, setAdminPassword] = useState("");
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState("");
    const [accountStatus, setAccountStatus] = useState(null);

    useEffect(() => {
        if (!settingsMode) getAccountSetupStatus().then(setAccountStatus).catch(() => setAccountStatus({ needsSetup: false }));
    }, [settingsMode]);

    const set = (key, value) => setProfile((current) => ({ ...current, [key]: value }));
    const inputClass = "min-h-11 rounded-[10px] border border-border bg-surface-0 px-3 text-text-1 outline-none focus:border-border-accent";

    const validateStep = () => {
        const next = {};
        if (step === 0 && !profile.businessName?.trim()) next.businessName = "Enter the business name.";
        if (step === 1) {
            if (!profile.addressLines?.trim()) next.addressLines = "Enter the business address.";
            if (!profile.city?.trim()) next.city = "Enter the city.";
            if (!profile.state) next.state = "Choose the state.";
            if (!validatePin(profile.pinCode)) next.pinCode = "Enter a 6-digit PIN code.";
            if (!validatePhone(profile.phone)) next.phone = "Enter a 10-digit business phone number.";
            if (!validateEmail(profile.email)) next.email = "Enter a valid email address.";
        }
        if (step === 2) {
            if (profile.gstRegistered) {
                const gstError = validateGstin(profile.gstin);
                if (gstError) next.gstin = gstError;
                else if (profile.state && profile.gstin?.slice(0, 2) !== stateCodes[profile.state]) next.gstin = "The GSTIN prefix does not match the selected state.";
            }
            if (profile.fssaiNumber && !validateFssai(profile.fssaiNumber)) next.fssaiNumber = "Enter a 14-digit FSSAI licence number.";
            if (profile.pan && !validatePan(profile.pan)) next.pan = "Enter a valid PAN, for example ABCDE1234F.";
        }
        if (step === 3) {
            if (!profile.ownerName?.trim()) next.ownerName = "Enter the owner's name.";
            if (!validatePhone(profile.ownerPhone)) next.ownerPhone = "Enter a 10-digit owner phone number.";
            if (!settingsMode && accountStatus?.needsSetup) {
                if (!profile.adminUsername?.trim()) next.adminUsername = "Enter an Admin username.";
                if (adminPassword.length < 8) next.adminPassword = "Use a password with at least 8 characters.";
                if (adminPassword !== confirmPassword) next.confirmPassword = "The passwords do not match.";
            }
        }
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const saveStep = () => {
        if (!validateStep()) return;
        const next = saveBusinessProfile({ ...profile, wizardStep: Math.min(step + 1, steps.length - 1) });
        setProfile(next);
        setMessage("");
    };

    const nextStep = () => {
        saveStep();
        if (validateStep()) setStep((current) => Math.min(current + 1, steps.length - 1));
    };

    const finish = async () => {
        if (!validateStep()) return;
        try {
            if (!settingsMode && accountStatus?.needsSetup && adminPassword) {
                await createInitialAdmin({ name: profile.ownerName, username: profile.adminUsername, password: adminPassword });
            }
            saveBusinessProfile(profile, { complete: true });
            setMessage("Business profile saved.");
            navigate(settingsMode ? "/settings" : "/", { replace: true });
        } catch (error) {
            setMessage(`Could not save: ${error.message}`);
        }
    };

    const progress = useMemo(() => ((step + 1) / steps.length) * 100, [step]);

    return (
        <main className="min-h-screen overflow-y-auto bg-surface-0 px-4 py-6 text-text-1">
            <section className="mx-auto max-w-3xl rounded-[20px] border border-border bg-surface-1 p-5 sm:p-7">
                <p className="text-sm font-semibold text-accent">Step {step + 1} of {steps.length}</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent transition-[width] duration-150" style={{ width: `${progress}%` }} /></div>
                <h1 className="mt-4 text-2xl font-semibold">{steps[step]}</h1>

                {step === 0 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Business / shop name" required error={errors.businessName}><input autoFocus value={profile.businessName} onChange={(event) => set("businessName", event.target.value)} className={inputClass} /></Field>
                    <Field label="Tagline"><input value={profile.tagline} onChange={(event) => set("tagline", event.target.value)} className={inputClass} /></Field>
                    <Field label="Legal or registered name"><input value={profile.legalName} onChange={(event) => set("legalName", event.target.value)} className={inputClass} /></Field>
                    <Field label="Business type"><select value={profile.businessType} onChange={(event) => set("businessType", event.target.value)} className={inputClass}><option value="restaurant">Restaurant</option><option value="cafe">Cafe</option><option value="juice_lassi">Juice / lassi shop</option><option value="bakery">Bakery</option><option value="cloud_kitchen">Cloud kitchen</option><option value="other">Other</option></select></Field>
                    <Field label="Logo"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => set("logoDataUrl", String(reader.result || "")); reader.readAsDataURL(file); }} className={inputClass} /></Field>
                </div>}

                {step === 1 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Address lines" required error={errors.addressLines}><textarea value={profile.addressLines} onChange={(event) => set("addressLines", event.target.value)} className={`${inputClass} min-h-20 resize-y`} /></Field>
                    <Field label="City" required error={errors.city}><input value={profile.city} onChange={(event) => set("city", event.target.value)} className={inputClass} /></Field>
                    <Field label="State" required error={errors.state}><select value={profile.state} onChange={(event) => set("state", event.target.value)} className={inputClass}><option value="">Choose a state</option>{indianStates.map((state) => <option key={state}>{state}</option>)}</select></Field>
                    <Field label="PIN code" required error={errors.pinCode}><input inputMode="numeric" maxLength={6} value={profile.pinCode} onChange={(event) => set("pinCode", event.target.value.replace(/\D/g, ""))} className={inputClass} /></Field>
                    <Field label="Business phone" required error={errors.phone}><input inputMode="tel" maxLength={10} value={profile.phone} onChange={(event) => set("phone", event.target.value.replace(/\D/g, ""))} className={inputClass} /></Field>
                    <Field label="WhatsApp number"><input inputMode="tel" maxLength={10} value={profile.whatsapp} onChange={(event) => set("whatsapp", event.target.value.replace(/\D/g, ""))} className={inputClass} /></Field>
                    <Field label="Email" required error={errors.email}><input type="email" value={profile.email} onChange={(event) => set("email", event.target.value)} className={inputClass} /></Field>
                    <Field label="Website or Instagram"><input value={profile.website} onChange={(event) => set("website", event.target.value)} className={inputClass} /></Field>
                </div>}

                {step === 2 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="GST registered?"><select value={profile.gstRegistered ? "yes" : "no"} onChange={(event) => set("gstRegistered", event.target.value === "yes")} className={inputClass}><option value="no">No</option><option value="yes">Yes</option></select></Field>
                    {profile.gstRegistered && <Field label="GSTIN" required error={errors.gstin}><input maxLength={15} value={profile.gstin} onChange={(event) => set("gstin", event.target.value.toUpperCase())} className={inputClass} /></Field>}
                    <Field label="GST scheme"><select value={profile.gstScheme} onChange={(event) => set("gstScheme", event.target.value)} className={inputClass}><option value="regular">Regular</option><option value="composition">Composition</option></select></Field>
                    <Field label="Default GST rate"><input type="number" min="0" max="100" value={profile.defaultGstRate} onChange={(event) => set("defaultGstRate", Number(event.target.value))} className={inputClass} /></Field>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={profile.pricesIncludeTax} onChange={(event) => set("pricesIncludeTax", event.target.checked)} /> Item prices include tax</label>
                    <Field label="FSSAI licence number" error={errors.fssaiNumber}><input inputMode="numeric" maxLength={14} value={profile.fssaiNumber} onChange={(event) => set("fssaiNumber", event.target.value.replace(/\D/g, ""))} className={inputClass} /></Field>
                    <Field label="FSSAI expiry"><input type="date" value={profile.fssaiExpiry} onChange={(event) => set("fssaiExpiry", event.target.value)} className={inputClass} /></Field>
                    <Field label="PAN" error={errors.pan}><input maxLength={10} value={profile.pan} onChange={(event) => set("pan", event.target.value.toUpperCase())} className={inputClass} /></Field>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={profile.printGstin} onChange={(event) => set("printGstin", event.target.checked)} /> Print GSTIN on the bill</label>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={profile.printFssai} onChange={(event) => set("printFssai", event.target.checked)} /> Print FSSAI on the bill</label>
                </div>}

                {step === 3 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Owner name" required error={errors.ownerName}><input value={profile.ownerName} onChange={(event) => set("ownerName", event.target.value)} className={inputClass} /></Field>
                    <Field label="Owner phone" required error={errors.ownerPhone}><input inputMode="tel" maxLength={10} value={profile.ownerPhone} onChange={(event) => set("ownerPhone", event.target.value.replace(/\D/g, ""))} className={inputClass} /></Field>
                    <Field label="Owner email"><input type="email" value={profile.ownerEmail} onChange={(event) => set("ownerEmail", event.target.value)} className={inputClass} /></Field>
                    {!settingsMode && accountStatus?.needsSetup && <>
                        <Field label="Admin username" required error={errors.adminUsername}><input value={profile.adminUsername} onChange={(event) => set("adminUsername", event.target.value)} className={inputClass} /></Field>
                        <Field label="Strong password" required error={errors.adminPassword}><input type="password" autoComplete="new-password" value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} className={inputClass} /></Field>
                        <Field label="Confirm password" required error={errors.confirmPassword}><input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass} /></Field>
                    </>}
                </div>}

                {step === 4 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Business-day cut-off"><input type="time" value={profile.businessDayCutoff} onChange={(event) => set("businessDayCutoff", event.target.value)} className={inputClass} /></Field>
                    <p className="text-xs text-text-3 sm:col-span-2">Orders after midnight still belong to the same day.</p>
                    <Field label="Opening hours"><input type="time" value={profile.openingHours} onChange={(event) => set("openingHours", event.target.value)} className={inputClass} /></Field>
                    <Field label="Closing hours"><input type="time" value={profile.closingHours} onChange={(event) => set("closingHours", event.target.value)} className={inputClass} /></Field>
                    <Field label="Default delivery charge"><input type="number" min="0" value={profile.deliveryCharge} onChange={(event) => set("deliveryCharge", Number(event.target.value))} className={inputClass} /></Field>
                    <Field label="Default parcel charge"><input type="number" min="0" value={profile.parcelCharge} onChange={(event) => set("parcelCharge", Number(event.target.value))} className={inputClass} /></Field>
                    <Field label="Service charge percent"><input type="number" min="0" max="100" value={profile.serviceChargePercent} onChange={(event) => set("serviceChargePercent", Number(event.target.value))} className={inputClass} /></Field>
                    <Field label="UPI ID"><input value={profile.upiId} onChange={(event) => set("upiId", event.target.value)} className={inputClass} /></Field>
                </div>}

                {step === 5 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Number of tables"><input type="number" min="0" value={profile.tableCount} onChange={(event) => { const count = Math.max(0, Number(event.target.value)); setProfile((current) => ({ ...current, tableCount: count, tableNames: Array.from({ length: count }, (_, index) => current.tableNames[index] || `T${index + 1}`) })); }} className={inputClass} /></Field>
                    <Field label="KOT numbering style"><select value={profile.kotNumberingStyle} onChange={(event) => set("kotNumberingStyle", event.target.value)} className={inputClass}><option value="daily">Reset daily</option><option value="continuous">Continuous</option></select></Field>
                    <div className="sm:col-span-2"><p className="mb-2 text-sm text-text-2">Table names</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{profile.tableNames.map((name, index) => <input key={index} aria-label={`Table ${index + 1} name`} value={name} onChange={(event) => setProfile((current) => ({ ...current, tableNames: current.tableNames.map((entry, entryIndex) => entryIndex === index ? event.target.value : entry) }))} className={inputClass} />)}</div></div>
                </div>}

                {step === 6 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Bill printer (Windows name or network IP)"><input value={profile.cashierPrinter} onChange={(event) => set("cashierPrinter", event.target.value)} className={inputClass} /></Field>
                    <Field label="KOT printer (Windows name or network IP)"><input value={profile.kotPrinter} onChange={(event) => set("kotPrinter", event.target.value)} className={inputClass} /></Field>
                    <Field label="Paper width"><select value={profile.paperWidth} onChange={(event) => set("paperWidth", Number(event.target.value))} className={inputClass}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></Field>
                    <Field label="Dots per line"><input type="number" value={profile.dotsPerLine} onChange={(event) => set("dotsPerLine", Number(event.target.value))} className={inputClass} /></Field>
                    <Field label="Print method"><select value={profile.printMethod} onChange={(event) => set("printMethod", event.target.value)} className={inputClass}><option value="direct">Direct (recommended)</option><option value="windows">Windows</option></select></Field>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={profile.printerCashierName} onChange={(event) => set("printerCashierName", event.target.checked)} /> Print cashier name</label>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={profile.showLogo} onChange={(event) => set("showLogo", event.target.checked)} /> Show logo</label>
                    <Field label="Footer message"><input value={profile.footerMessage} onChange={(event) => set("footerMessage", event.target.value)} className={inputClass} /></Field>
                </div>}

                {step === 7 && <div className="mt-5 grid gap-3">
                    {[["empty","Start with an empty menu"],["sample","Start with a small sample menu"],["csv","Import from CSV / Excel"]].map(([value,label]) => <label key={value} className="flex min-h-11 items-center gap-3 rounded-[10px] border border-border px-3"><input type="radio" name="menuChoice" checked={profile.menuChoice === value} onChange={() => set("menuChoice", value)} />{label}</label>)}
                </div>}

                {step === 8 && <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="radio" name="computerRole" checked={profile.computerRole === "host"} onChange={() => set("computerRole", "host")} /> This is the main (host) computer</label>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="radio" name="computerRole" checked={profile.computerRole === "client"} onChange={() => set("computerRole", "client")} /> This is an additional computer (client)</label>
                    {profile.computerRole === "client" && <Field label="Pairing code"><input value={profile.pairingCode} onChange={(event) => set("pairingCode", event.target.value)} className={inputClass} /></Field>}
                    <Field label="Backup folder"><input value={profile.backupFolder} onChange={(event) => set("backupFolder", event.target.value)} className={inputClass} /></Field>
                    <Field label="Also copy to USB or another folder"><input value={profile.usbBackupFolder} onChange={(event) => set("usbBackupFolder", event.target.value)} className={inputClass} /></Field>
                </div>}

                {message && <p className="mt-4 text-sm text-danger" role="alert">{message}</p>}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <button type="button" onClick={() => setStep((current) => Math.max(0, current - 1))} disabled={step === 0} className="min-h-11 rounded-[10px] border border-border px-5 text-sm font-semibold disabled:opacity-40">Back</button>
                    <div className="flex flex-wrap gap-2">
                        {step < 8 && <button type="button" onClick={() => { saveStep(); setStep((current) => Math.min(current + 1, steps.length - 1)); }} className="min-h-11 rounded-[10px] px-4 text-sm text-text-3">Skip this step</button>}
                        {step < 8 ? <button type="button" onClick={nextStep} className="min-h-11 rounded-[10px] bg-accent px-5 text-sm font-semibold text-ink">Next</button> : <button type="button" onClick={() => void finish()} className="min-h-11 rounded-[10px] bg-accent px-5 text-sm font-semibold text-ink">{settingsMode ? "Save" : "Finish setup"}</button>}
                    </div>
                </div>
            </section>
        </main>
    );
};

export default BusinessProfile;
