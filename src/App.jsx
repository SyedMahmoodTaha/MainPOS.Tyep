import { lazy, Suspense, useEffect, useState } from "react"
import { HashRouter as Router, Navigate, Route, Routes, useLocation } from "react-router-dom"
import Header from "./components/shared/header"
import { getCurrentUser } from "./utils/auth"
import { hydrateOrdersFromDb } from "./utils/orderStorage"
import { applySyncSnapshot, connectSyncClient, getSyncSettings } from "./utils/networkSync"
import { applyTheme, getStoredTheme } from "./components/shared/themeToggle"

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

function App() {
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
      if (settings?.enabled && settings?.mode === "client" && settings?.host) {
        connectSyncClient(settings);
        return;
      }
      await hydrateOrdersFromDb();
    };
    void initializeOrders().catch((error) => console.error("Could not initialize POS orders:", error));
    return () => { active = false; };
  }, [])

  useEffect(() => {
    if (!window.tyepDesktop?.onOrdersSynced) return undefined;
    return window.tyepDesktop.onOrdersSynced((orders) => {
      if (!Array.isArray(orders)) return;
      localStorage.setItem("tyep-orders-v2", JSON.stringify(orders));
      window.dispatchEvent(new Event("tyep-orders-updated"));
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

  return (
    <>
      <Router>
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
    window.addEventListener("tyep-sync-version", onSyncVersion)
    return () => {
      active = false
      stopListening()
      window.removeEventListener("tyep-sync-version", onSyncVersion)
    }
  }, [])

  const installUpdate = async () => {
    if (!window.confirm("This closes Tyep POS and installs the update. Continue only when no sale or checkout is in progress. Update the host and client to the same version.")) return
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
        <aside className="fixed left-4 right-4 top-4 z-[100] mx-auto max-w-3xl rounded-xl border border-amber-500 bg-[#332b1b] p-4 text-sm text-[#fff1c2] shadow-xl" role="status">
          This PC is running v{versionMismatch.localVersion}; the host is running v{versionMismatch.hostVersion}. Update both PCs to the same version.
        </aside>
      )}
      {updateReady && (
        <aside className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-3xl rounded-xl border border-[#777] bg-[#2a2a2a] p-4 text-sm text-[#f5f5f5] shadow-xl" role="status">
          <p className="font-semibold">A Tyep POS update is ready.</p>
          <p className="mt-1 text-[#ababab]">It will not restart on its own. Update both PCs together, and restart only when no sale or checkout is open.</p>
          {updateError && <p className="mt-2 text-[#f08080]" role="alert">Could not install update: {updateError}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void installUpdate()} className="rounded-lg bg-[#d3d3d3] px-4 py-2 font-semibold text-[#1a1a1a]">Restart now</button>
            <button type="button" onClick={() => setUpdateReady(false)} className="rounded-lg border border-[#555] px-4 py-2">Later</button>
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
  const [deliveryVisited, setDeliveryVisited] = useState(location.pathname === "/delivery")
  const canAccessDelivery = ["Admin", "Manager"].includes(currentUser?.role)
  const isDeliveryRoute = location.pathname === "/delivery"
  if (!isAuthenticated && location.pathname !== "/Auth") {
    return <Navigate to="/Auth" state={{ from: location.pathname }} replace />
  }

  return (
    <>
      {isAuthenticated && location.pathname === "/" && <Header />}
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#1f1f1f] text-[#ababab]">Loading...</div>}>
        {isAuthenticated && canAccessDelivery && (deliveryVisited || isDeliveryRoute) && (
          <div className={isDeliveryRoute ? "" : "hidden"}>
            <Delivery />
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home onDeliveryOpen={() => setDeliveryVisited(true)} />} />
          <Route path="/new-order" element={<NewOrder />} />
          <Route path="/Auth" element={<Auth />} />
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
      </Suspense>
    </>
  )
}

export default App
