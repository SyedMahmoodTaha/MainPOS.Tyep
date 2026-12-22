import { lazy, Suspense, useEffect, useState } from "react"
import { HashRouter as Router, Navigate, Route, Routes, useLocation } from "react-router-dom"
import Header from "./components/shared/header"
import { getCurrentUser } from "./utils/auth"
import { hydrateOrdersFromDb } from "./utils/orderStorage"
import { hydrateHeldOrdersFromDb } from "./utils/heldOrderStorage"
import { replaceCachedOrders } from "./utils/orderCache"
import { applySyncSnapshot, connectSyncClient, getSyncSettings } from "./utils/networkSync"
import { applyTheme, getStoredTheme } from "./components/shared/themeToggle"
import InteractionHost from "./components/shared/InteractionHost"
import LoadingSkeleton from "./components/shared/LoadingSkeleton"
import { requestConfirmation } from "./utils/interactions"
import ScreenErrorBoundary from "./components/shared/ScreenErrorBoundary"

const Home = lazy(() => import("./pages/Home.jsx"))
const Auth = lazy(() => import("./pages/Auth.jsx"))
const NewOrder = lazy(() => import("./pages/NewOrder.jsx"))
const Orders = lazy(() => import("./pages/Orders.jsx"))
const Settings = lazy(() => import("./pages/Settings.jsx"))
const NetworkSync = lazy(() => import("./pages/NetworkSync.jsx"))
const AllOrders = lazy(() => import("./pages/AllOrders.jsx"))
const BillPrintingPreferences = lazy(() => import("./pages/BillPrintingPreferences.jsx"))
const AdminSettings = lazy(() => import("./pages/AdminSettings.jsx"))
const Developer = lazy(() => import("./pages/Developer.jsx"))
const Staff = lazy(() => import("./pages/Staff.jsx"))
const MyAccount = lazy(() => import("./pages/MyAccount.jsx"))
const Customers = lazy(() => import("./pages/Customers.jsx"))
const Inventory = lazy(() => import("./pages/Inventory.jsx"))
const MoreSettings = lazy(() => import("./pages/MoreSettings.jsx"))
const QuickActionSettings = lazy(() => import("./pages/QuickActionSettings.jsx"))
const Version = lazy(() => import("./pages/Version.jsx"))
const Tables = lazy(() => import("./pages/Tables.jsx"))
const Delivery = lazy(() => import("./pages/Delivery.jsx"))
const BusinessProfile = lazy(() => import("./pages/BusinessProfile.jsx"))

function App() {
  const [ordersReady, setOrdersReady] = useState(false)
  const [initializationError, setInitializationError] = useState("")
  const [retryInitialization, setRetryInitialization] = useState(0)

  useEffect(() => {
    applyTheme(getStoredTheme())

    let active = true;
    const initializeOrders = async () => {
      if (window.tyepDesktop) {
        const wasCleaned = await window.tyepDesktop.prepareCleanWindowsData?.();
        if (wasCleaned) {
          localStorage.removeItem("tyep-orders-v2");
          localStorage.removeItem("tyep-bill-sequence-v2");
        }
      }
      const settings = await getSyncSettings();
      if (!active) return;
      const clientMode = settings?.mode === "client";
      await hydrateHeldOrdersFromDb({ clientMode });
      if (!active) return;
      if (settings?.enabled && settings?.mode === "client" && settings?.host) {
        connectSyncClient(settings);
      } else if (!clientMode) {
        await hydrateOrdersFromDb();
      }
      if (active) {
        setInitializationError("");
        setOrdersReady(true);
      }
    };
    void initializeOrders().catch((error) => {
      console.error("Could not initialize POS data:", error);
      if (active) {
        setInitializationError(error instanceof Error ? error.message : String(error));
        window.dispatchEvent(new Event("tyep-first-interactive"));
      }
    });
    return () => { active = false; };
  }, [retryInitialization])

  useEffect(() => {
    if (!window.tyepDesktop?.onOrdersSynced) return undefined;
    return window.tyepDesktop.onOrdersSynced((orders) => {
      if (!Array.isArray(orders)) return;
      replaceCachedOrders(orders);
    });
  }, [])

  useEffect(() => {
    if (!window.tyepDesktop?.onSyncState) return undefined;
    return window.tyepDesktop.onSyncState((snapshot) => {
      void applySyncSnapshot(snapshot, false);
    });
  }, [])

  useEffect(() => {
    if (!import.meta.env.VITE_FIREBASE_API_KEY
      || !import.meta.env.VITE_FIREBASE_AUTH_DOMAIN
      || !import.meta.env.VITE_FIREBASE_PROJECT_ID
      || !import.meta.env.VITE_FIREBASE_APP_ID) return undefined;
    let active = true;
    let stopOrderListener;
    void import("./utils/deliveryCloud").then(({ startDeliveryOrderSync }) => {
      if (active) {
        stopOrderListener = startDeliveryOrderSync();
      }
    }).catch((error) => console.error("Could not start delivery cloud sync:", error));
    return () => {
      active = false;
      stopOrderListener?.();
    };
  }, [])

  if (!ordersReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-0 px-6 text-text-1">
        <section className="max-w-lg rounded-[16px] border border-border bg-surface-1 p-6 text-center">
          {initializationError ? (
            <>
              <h1 className="text-lg font-semibold">Tyep could not load saved data</h1>
              <p className="mt-2 text-sm text-text-3">{initializationError}</p>
              <p className="mt-2 text-sm text-text-3">Check that Tyep can access its saved data folder, then try again.</p>
              <button type="button" onClick={() => setRetryInitialization((attempt) => attempt + 1)} className="mt-5 min-h-11 rounded-[10px] bg-accent px-5 font-semibold text-ink">
                Retry
              </button>
            </>
          ) : (
            <LoadingSkeleton label="Loading saved orders and held orders" rows={3} />
          )}
        </section>
      </main>
    )
  }

  return (
    <>
      <Router>
        <InteractionHost />
        <UpdateNotices />
        <AppRoutes />
      </Router>
    </>
  )
}

function UpdateNotices() {
  const [updateReady, setUpdateReady] = useState(false)
  const [updateError, setUpdateError] = useState("")
  const [versionMismatch, setVersionMismatch] = useState(null)
  const [orderStorageError, setOrderStorageError] = useState("")
  const [unexpectedError, setUnexpectedError] = useState("")

  useEffect(() => {
    if (!window.tyepDesktop) return undefined
    let active = true
    const refreshUpdateState = async () => {
      try {
        const state = await window.tyepDesktop.getUpdateState()
        if (active) setUpdateReady(state.ready === true)
      } catch (error) {
        console.error("Could not read the auto-update status:", error)
      }
    }
    void refreshUpdateState()
    const stopListening = window.tyepDesktop.onUpdateReady(() => setUpdateReady(true))
    const onSyncVersion = (event) => {
      const { localVersion, hostVersion } = event.detail || {}
      setVersionMismatch(localVersion && hostVersion && localVersion !== hostVersion
        ? { localVersion, hostVersion }
        : null)
    }
    const onOrderStorageError = (event) => setOrderStorageError(event.detail?.message || "The order could not be saved.");
    const onUnexpectedError = (event) => setUnexpectedError(event.detail?.message || "Tyep hit an unexpected error. Your saved orders are safe.");
    const stopAppError = window.tyepDesktop?.onAppError?.((error) => {
      setUnexpectedError(error?.message || "Tyep hit an unexpected error. Your saved orders are safe.");
    });
    window.addEventListener("tyep-sync-version", onSyncVersion)
    window.addEventListener("tyep-orders-storage-error", onOrderStorageError)
    window.addEventListener("tyep-app-error", onUnexpectedError)
    return () => {
      active = false
      stopListening()
      window.removeEventListener("tyep-sync-version", onSyncVersion)
      window.removeEventListener("tyep-orders-storage-error", onOrderStorageError)
      window.removeEventListener("tyep-app-error", onUnexpectedError)
      stopAppError?.()
    }
  }, [])

  const installUpdate = async () => {
    const confirmed = await requestConfirmation({
      title: "Install the update?",
      message: "This closes Tyep POS and installs the update. Continue only when no sale or checkout is in progress. Update the host and client to the same version.",
      confirmLabel: "Restart and install",
      tone: "neutral",
    })
    if (!confirmed) return
    setUpdateError("")
    try {
      await window.tyepDesktop.installUpdate()
    } catch (error) {
      console.error("Could not install the POS update:", error)
      setUpdateError(error.message)
    }
  }

  return (
    <>
      {versionMismatch && (
        <aside className="fixed left-4 right-4 top-4 z-[100] mx-auto max-w-3xl rounded-xl border border-amber-500 bg-warning-soft p-4 text-sm text-warning-text shadow-xl" role="status">
          This PC is running v{versionMismatch.localVersion}; the host is running v{versionMismatch.hostVersion}. Update both PCs to the same version.
        </aside>
      )}
      {orderStorageError && (
        <aside className="fixed left-4 right-4 top-4 z-[110] mx-auto max-w-3xl rounded-xl border border-border-danger bg-surface-1 p-4 text-sm text-danger" role="alert">
          Could not save the order: {orderStorageError}
          <button type="button" onClick={() => setOrderStorageError("")} className="ml-3 underline">Dismiss</button>
        </aside>
      )}
      {unexpectedError && (
        <aside className="fixed left-4 right-4 top-4 z-[120] mx-auto max-w-3xl rounded-xl border border-border-danger bg-surface-1 p-4 text-sm text-danger shadow-xl" role="alert">
          <p>{unexpectedError}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => window.location.reload()} className="min-h-10 rounded-lg bg-accent px-4 font-semibold text-ink">Reload</button>
            <button type="button" onClick={() => setUnexpectedError("")} className="min-h-10 rounded-lg border border-border-strong px-4 font-semibold">Dismiss</button>
          </div>
        </aside>
      )}
      {updateReady && (
        <aside className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-3xl rounded-xl border border-border-strong bg-surface-1 p-4 text-sm text-text-1 shadow-xl" role="status">
          <p className="font-semibold">A Tyep POS update is ready.</p>
          <p className="mt-1 text-text-3">It will not restart on its own. Update both PCs together, and restart only when no sale or checkout is open.</p>
          {updateError && <p className="mt-2 text-danger" role="alert">Could not install update: {updateError}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void installUpdate()} className="rounded-lg bg-accent px-4 py-2 font-semibold text-ink">Restart now</button>
            <button type="button" onClick={() => setUpdateReady(false)} className="rounded-lg border border-border-strong px-4 py-2">Later</button>
          </div>
        </aside>
      )}
    </>
  )
}

function AppRoutes() {
  const location = useLocation()
  const isAuthenticated = Boolean(getCurrentUser())
  const currentUser = getCurrentUser()
  const canAccessDelivery = ["Admin", "Manager"].includes(currentUser?.role)
  const isDeliveryRoute = location.pathname === "/delivery"
  if (!isAuthenticated && location.pathname !== "/Auth") {
    return <Navigate to="/Auth" state={{ from: location.pathname }} replace />
  }

  return (
    <>
      {isAuthenticated && location.pathname === "/" && <Header />}
      <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-surface-0 px-6 text-text-3">
        <LoadingSkeleton label="Loading page" rows={4} className="w-full max-w-3xl" />
      </main>}>
        {isAuthenticated && canAccessDelivery && isDeliveryRoute && <Delivery />}
        <ScreenErrorBoundary key={location.pathname}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/new-order" element={<NewOrder />} />
          <Route path="/Auth" element={<Auth />} />
          <Route path="/business-profile" element={<BusinessProfile />} />
          <Route path="/Tables" element={<Tables />} />
          <Route path="/Orders" element={<Orders />} />
          <Route path="/delivery" element={canAccessDelivery ? null : <Navigate to="/" replace />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/network-sync" element={currentUser?.role === "Admin" ? <NetworkSync /> : <Navigate to="/" replace />} />
          <Route path="/customers" element={["Admin", "Manager", "Assistant Manager"].includes(currentUser?.role) ? <Customers /> : <Navigate to="/" replace />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/more-settings" element={<MoreSettings />} />
          <Route path="/quick-action-settings" element={<QuickActionSettings />} />
          <Route path="/version" element={<Version />} />
          <Route path="/all-orders" element={["Admin", "Manager", "Assistant Manager"].includes(currentUser?.role) ? <AllOrders /> : <Navigate to="/" replace />} />
          <Route path="/bill-printing-preferences" element={<BillPrintingPreferences />} />
          <Route path="/admin-settings" element={currentUser?.role === "Admin" ? <AdminSettings /> : <Navigate to="/" replace />} />
          <Route path="/developer" element={["Admin", "Manager", "Assistant Manager"].includes(currentUser?.role) ? <Developer /> : <Navigate to="/" replace />} />
          <Route path="/staff-users" element={["Admin", "Manager"].includes(currentUser?.role) ? <Staff /> : <Navigate to="/" replace />} />
          <Route path="/my-account" element={<MyAccount />} />
        </Routes>
        </ScreenErrorBoundary>
      </Suspense>
    </>
  )
}

export default App
