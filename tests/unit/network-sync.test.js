import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = new Map();
const session = new Map();
const timers = new Map();
let nextTimerId = 1;
let nextUuid = 1;

const makeStorage = (map) => ({
  getItem: (key) => map.get(key) ?? null,
  setItem: (key, value) => map.set(key, String(value)),
  removeItem: (key) => map.delete(key),
});

it("prefers an exact user match over a stale renamed-user alias", async () => {
  session.set("tyep-auth-user", JSON.stringify({ username: "cashier", role: "Cashier" }));
  const { applySyncSnapshot } = await importSync();
  await applySyncSnapshot(defaultSnapshot({
    users: [
      { username: "new-cashier", originalUsername: "cashier", role: "Cashier" },
      { username: "cashier", role: "Cashier" },
    ],
  }));

  expect(session.has("tyep-auth-user")).toBe(true);
  expect(window.location.reload).not.toHaveBeenCalled();
});

class FakeSocket {
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances = [];
  static throwOnCreate = false;

  constructor(url) {
    if (FakeSocket.throwOnCreate) throw new Error("socket creation failed");
    this.url = url;
    this.readyState = 0;
    this.listeners = new Map();
    this.send = vi.fn();
    this.close = vi.fn(() => {
      this.readyState = FakeSocket.CLOSED;
      this.emit("close", { code: 1000 });
    });
    FakeSocket.instances.push(this);
  }

  addEventListener(type, callback) {
    this.listeners.set(type, [...(this.listeners.get(type) || []), callback]);
  }

  emit(type, event = {}) {
    for (const callback of this.listeners.get(type) || []) callback(event);
  }

  open() {
    this.readyState = FakeSocket.OPEN;
    this.emit("open");
  }

  message(payload) {
    this.emit("message", { data: typeof payload === "string" ? payload : JSON.stringify(payload) });
  }
}

const defaultSnapshot = (overrides = {}) => ({
  type: "sync-state",
  version: 1,
  catalog: { menuItems: [] },
  tables: ["R1"],
  shopStaff: [],
  orders: [],
  printerSettings: {},
  users: [],
  ...overrides,
});

const connectSettings = { enabled: true, mode: "client", host: "127.0.0.1", port: 4099 };
const importSync = async () => {
  vi.resetModules();
  return import("../../src/utils/networkSync.js");
};

beforeEach(() => {
  storage.clear();
  session.clear();
  timers.clear();
  nextTimerId = 1;
  nextUuid = 1;
  FakeSocket.instances = [];
  FakeSocket.throwOnCreate = false;
  globalThis.localStorage = makeStorage(storage);
  globalThis.sessionStorage = makeStorage(session);
  globalThis.WebSocket = FakeSocket;
  vi.stubGlobal("crypto", { randomUUID: () => `uuid-${String(nextUuid++).padStart(8, "0")}` });
  globalThis.window = {
    tyepDesktop: null,
    __tyepSyncStatus: "disconnected",
    dispatchEvent: vi.fn(),
    setTimeout: vi.fn((callback, delay) => {
      const id = nextTimerId++;
      timers.set(id, { callback, delay });
      return id;
    }),
    clearTimeout: vi.fn((id) => timers.delete(id)),
    location: { reload: vi.fn() },
  };
});

describe("host/client sync utility", () => {
  it("uses standalone settings without a desktop bridge", async () => {
    const { getSyncSettings } = await importSync();
    await expect(getSyncSettings()).resolves.toEqual({ mode: "standalone", host: "", port: 4099 });
  });

  it("persists normalized browser settings and delegates them to Electron", async () => {
    window.tyepDesktop = { setSyncSettings: vi.fn().mockResolvedValue(undefined) };
    const { setSyncSettings, getSyncSettings } = await importSync();
    const settings = await setSyncSettings({ enabled: 1, mode: "host", host: "localhost", port: "4100" });
    expect(settings).toEqual({ enabled: true, mode: "host", host: "localhost", port: 4100 });
    expect(window.tyepDesktop.setSyncSettings).toHaveBeenCalledWith(settings);
    await expect(getSyncSettings()).resolves.toEqual(settings);
  });

  it("pushes host orders through Electron and skips disabled settings", async () => {
    const syncOrders = vi.fn().mockResolvedValue(undefined);
    window.tyepDesktop = { syncOrders };
    const { pushOrdersToHost } = await importSync();
    storage.set("tyep-sync-settings-v1", JSON.stringify({ enabled: true, mode: "host" }));
    await pushOrdersToHost([{ id: "host-order" }]);
    expect(syncOrders).toHaveBeenCalledWith([{ id: "host-order" }]);

    syncOrders.mockClear();
    storage.set("tyep-sync-settings-v1", JSON.stringify({ enabled: false, mode: "host" }));
    await pushOrdersToHost([{ id: "ignored-order" }]);
    expect(syncOrders).not.toHaveBeenCalled();
  });

  it("falls back to local settings when desktop reads fail and logs corrupt browser JSON", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    window.tyepDesktop = { getSyncSettings: vi.fn().mockRejectedValue(new Error("bridge unavailable")) };
    const { getSyncSettings } = await importSync();
    await expect(getSyncSettings()).resolves.toEqual({ mode: "standalone", host: "", port: 4099 });
    storage.set("tyep-sync-settings-v1", "{");
    await expect(getSyncSettings()).resolves.toEqual({ mode: "standalone", host: "", port: 4099 });
    expect(error).toHaveBeenCalledTimes(3);
    error.mockRestore();
  });

  it("ignores non-snapshot JSON messages after authorization without logging an error", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.open();
    socket.message({ type: "sync-authorized" });
    error.mockClear();
    socket.message("null");

    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("keeps a still-authorized username and role signed in after sync", async () => {
    session.set("tyep-auth-user", JSON.stringify({ username: "cashier", role: "Cashier" }));
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot({
      users: [{ username: "cashier", role: "Cashier" }],
    }));
    expect(session.has("tyep-auth-user")).toBe(true);
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it("signs out users removed or demoted by the host snapshot", async () => {
    session.set("tyep-auth-user", JSON.stringify({ username: "cashier", role: "Cashier" }));
    const signOut = vi.fn().mockResolvedValue(undefined);
    window.tyepDesktop = { signOut };
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot({
      users: [{ username: "cashier", role: "Staff" }],
    }));

    expect(session.has("tyep-auth-user")).toBe(false);
    expect(signOut).toHaveBeenCalledOnce();
    expect(window.location.reload).toHaveBeenCalledOnce();
  });

  it("uses a desktop settings result only when the bridge returns a value", async () => {
    window.tyepDesktop = { getSyncSettings: vi.fn().mockResolvedValue(null) };
    storage.set("tyep-sync-settings-v1", JSON.stringify({ enabled: true, mode: "host", port: 4000 }));
    const { getSyncSettings } = await importSync();
    await expect(getSyncSettings()).resolves.toEqual({ enabled: true, mode: "host", port: 4000 });
  });

  it("prefers and caches sync settings returned by the desktop bridge", async () => {
    const desktopSettings = { enabled: true, mode: "client", host: "pos-host", port: 4100 };
    window.tyepDesktop = { getSyncSettings: vi.fn().mockResolvedValue(desktopSettings) };
    const { getSyncSettings } = await importSync();
    await expect(getSyncSettings()).resolves.toEqual(desktopSettings);
    expect(storage.get("tyep-sync-settings-v1")).toBe(JSON.stringify(desktopSettings));
  });

  it("uses a saved client name when requesting host approval", async () => {
    storage.set("tyep-sync-client-name-v1", "Front Counter");
    const { setSyncSettings } = await importSync();
    await setSyncSettings(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.open();
    expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({
      type: "connection-request",
      clientName: "Front Counter",
    });
  });

  it("contains malformed pending JSON while replacing it with a new update", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    storage.set("tyep-sync-pending-v1", "{");
    const { setSyncSettings, pushOrdersToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushOrdersToHost([{ id: "fresh-order" }]);
    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))["orders-sync"].orders).toEqual([{ id: "fresh-order" }]);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("normalizes valid non-object pending JSON before queueing", async () => {
    storage.set("tyep-sync-pending-v1", JSON.stringify("invalid-queue"));
    const { setSyncSettings, pushSharedDataToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushSharedDataToHost("catalog-sync", { catalog: { menuItems: [] } });
    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))).toHaveProperty("catalog-sync");
  });

  it("clears a client token and pending queue when its host address changes", async () => {
    storage.set("tyep-sync-settings-v1", JSON.stringify(connectSettings));
    storage.set("tyep-sync-client-token-v1", "old-token");
    storage.set("tyep-sync-pending-v1", JSON.stringify({ stale: { updateId: "old" } }));
    const { setSyncSettings } = await importSync();
    await setSyncSettings({ ...connectSettings, host: "192.168.1.2" });
    expect(storage.has("tyep-sync-client-token-v1")).toBe(false);
    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))).toEqual({});
    expect(FakeSocket.instances.at(-1).url).toBe("ws://192.168.1.2:4099");
  });

  it("queues order updates and preserves deleted order IDs while disconnected", async () => {
    const { setSyncSettings, pushOrdersToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushOrdersToHost([{ id: "order-2" }], ["order-1"]);
    await pushOrdersToHost([{ id: "order-3" }], ["order-2"]);
    const queued = JSON.parse(storage.get("tyep-sync-pending-v1"))["orders-sync"];
    expect(queued.orders).toEqual([{ id: "order-3" }]);
    expect(queued.deletedOrderIds).toEqual(["order-1", "order-2"]);
    expect(queued.from).toBe("client");
    expect(queued.updateId).toBeTruthy();
  });

  it("uses an empty deleted-order list when an orders payload omits it", async () => {
    const { setSyncSettings, pushSharedDataToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushSharedDataToHost("orders-sync", { orders: [{ id: "order-4" }] });

    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))["orders-sync"].deletedOrderIds).toEqual([]);
  });

  it("queues shared customer data separately and replaces other shared update types", async () => {
    const { setSyncSettings, pushSharedDataToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushSharedDataToHost("customer-notes-sync", { customerId: "c1", notes: "first" });
    await pushSharedDataToHost("customer-notes-sync", { customerId: "c2", notes: "second" });
    await pushSharedDataToHost("catalog-sync", { catalog: { menuItems: ["new"] } });
    const pending = JSON.parse(storage.get("tyep-sync-pending-v1"));
    expect(Object.keys(pending).sort()).toEqual(["catalog-sync", "customer-notes-sync:c1", "customer-notes-sync:c2"]);
    expect(pending["catalog-sync"]).not.toHaveProperty("deletedOrderIds");
    expect(pending["customer-notes-sync:c1"]).not.toHaveProperty("deletedOrderIds");
  });

  it("replaces queued notes for the same customer without duplicating the key", async () => {
    const { setSyncSettings, pushSharedDataToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushSharedDataToHost("customer-notes-sync", { customerId: "c1", notes: "old" });
    await pushSharedDataToHost("customer-notes-sync", { customerId: "c1", notes: "new" });

    const pending = JSON.parse(storage.get("tyep-sync-pending-v1"));
    expect(Object.keys(pending)).toEqual(["customer-notes-sync:c1"]);
    expect(pending["customer-notes-sync:c1"].notes).toBe("new");
  });

  it("sends queued updates after an authorized socket opens", async () => {
    storage.set("tyep-sync-pending-v1", JSON.stringify({
      "catalog-sync": { type: "catalog-sync", updateId: "queued" },
    }));
    const { setSyncSettings, pushSharedDataToHost } = await importSync();
    await setSyncSettings(connectSettings);
    await pushSharedDataToHost("tables-sync", { tables: ["R1"] });
    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))).toHaveProperty("tables-sync");
    const socket = FakeSocket.instances[0];
    socket.open();
    await pushSharedDataToHost("settings-sync", { setting: "waiting-for-approval" });
    expect(JSON.parse(socket.send.mock.calls[0][0])).toMatchObject({
      type: "connection-request",
      clientName: "POS-uuid-000",
    });
    expect(storage.get("tyep-sync-client-name-v1")).toBe("POS-uuid-000");
    expect(window.__tyepSyncStatus).toBe("requesting-approval");
    expect(socket.send).toHaveBeenCalledOnce();
    expect(socket.send.mock.calls.map(([message]) => JSON.parse(message)))
      .not.toContainEqual(expect.objectContaining({ type: "settings-sync" }));
    socket.message({ type: "sync-authorized", clientId: "device-1", token: "new-token" });
    expect(window.__tyepSyncStatus).toBe("connected");
    expect(storage.get("tyep-sync-client-token-v1")).toBe("new-token");
    expect(socket.send.mock.calls.map(([message]) => JSON.parse(message))).toEqual([
      expect.objectContaining({ type: "connection-request" }),
      expect.objectContaining({ updateId: "queued" }),
      expect.objectContaining({ type: "tables-sync" }),
      expect.objectContaining({ type: "settings-sync", setting: "waiting-for-approval" }),
    ]);
    await pushSharedDataToHost("settings-sync", { setting: "fresh" });
    expect(socket.send.mock.calls.map(([message]) => JSON.parse(message)))
      .toContainEqual(expect.objectContaining({ type: "settings-sync", setting: "fresh" }));
  });

  it("authenticates with a cached token and handles host approval messages", async () => {
    storage.set("tyep-sync-client-token-v1", "cached-token");
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.open();
    expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({ type: "authenticate", token: "cached-token" });
    expect(window.__tyepSyncStatus).toBe("authenticating");
    socket.message({ type: "connection-pending" });
    expect(window.__tyepSyncStatus).toBe("waiting-approval");
    socket.message({ type: "sync-authorized", clientId: "device-1" });
    expect(window.__tyepSyncStatus).toBe("connected");
    expect(storage.get("tyep-sync-client-token-v1")).toBe("cached-token");
    expect(window.dispatchEvent.mock.calls.map(([event]) => event.type))
      .toContain("tyep-sync-status-updated");
  });

  it("closes an active socket when disconnected", async () => {
    const { connectSyncClient, disconnectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.open();
    disconnectSyncClient();
    expect(socket.close).toHaveBeenCalledOnce();
    expect(window.__tyepSyncSocket).toBeNull();
    expect(window.__tyepSyncStatus).toBe("disconnected");
  });

  it("cancels a pending reconnect when disconnected", async () => {
    const { connectSyncClient, disconnectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].emit("close", { code: 1006 });
    const [timerId] = timers.keys();
    expect(timers.has(timerId)).toBe(true);

    disconnectSyncClient();
    expect(timers.has(timerId)).toBe(false);
    expect(window.__tyepSyncSocket).toBeNull();
    expect(window.__tyepSyncStatus).toBe("disconnected");
  });

  it("reconnects after an unexpected close using the scheduled backoff", async () => {
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].emit("close", { code: 1006 });
    const [[firstTimerId, { callback, delay }]] = timers.entries();
    expect(delay).toBe(1000);

    timers.delete(firstTimerId);
    callback();
    expect(FakeSocket.instances).toHaveLength(2);
    expect(FakeSocket.instances[1].url).toBe("ws://127.0.0.1:4099");
    FakeSocket.instances[1].emit("close", { code: 1006 });
    expect([...timers.values()].at(-1).delay).toBe(2000);
  });

  it("reopens a closed socket when a client update is queued", async () => {
    const { setSyncSettings, pushSharedDataToHost } = await importSync();
    await setSyncSettings(connectSettings);
    FakeSocket.instances[0].readyState = FakeSocket.CLOSED;
    await pushSharedDataToHost("tables-sync", { tables: ["R2"] });

    expect(FakeSocket.instances).toHaveLength(2);
    expect(FakeSocket.instances[1].url).toBe("ws://127.0.0.1:4099");
    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))["tables-sync"].tables).toEqual(["R2"]);
  });

  it("does not let a stale socket close event clear its replacement", async () => {
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const oldSocket = FakeSocket.instances[0];
    oldSocket.readyState = FakeSocket.CLOSED;
    connectSyncClient(connectSettings);
    const currentSocket = FakeSocket.instances[1];

    oldSocket.emit("close", { code: 1006 });
    expect(window.__tyepSyncSocket).toBe(currentSocket);
    const [{ callback }] = [...timers.values()];
    callback();
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it("does not send or replace a socket while the current socket is closing", async () => {
    const { connectSyncClient, pushSharedDataToHost } = await importSync();
    storage.set("tyep-sync-settings-v1", JSON.stringify(connectSettings));
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.readyState = FakeSocket.CLOSING;
    window.__tyepSyncStatus = "connected";
    await pushSharedDataToHost("tables-sync", { tables: ["R3"] });

    expect(FakeSocket.instances).toHaveLength(1);
    expect(socket.send).not.toHaveBeenCalled();
  });

  it("replaces a closing socket when a new connection is explicitly requested", async () => {
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].readyState = FakeSocket.CLOSING;
    connectSyncClient(connectSettings);
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it("disconnects an existing socket when direct connection settings are invalid", async () => {
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    connectSyncClient({ ...connectSettings, enabled: false });

    expect(socket.close).toHaveBeenCalledOnce();
    expect(window.__tyepSyncSocket).toBeNull();
    expect(window.__tyepSyncStatus).toBe("disconnected");
  });

  it("disconnects an existing client when direct settings change to host mode", async () => {
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    connectSyncClient({ ...connectSettings, mode: "host" });

    expect(socket.close).toHaveBeenCalledOnce();
    expect(window.__tyepSyncSocket).toBeNull();
    expect(window.__tyepSyncStatus).toBe("disconnected");
  });

  it("safely ignores a direct connection request with no settings", async () => {
    const { connectSyncClient } = await importSync();
    expect(() => connectSyncClient()).not.toThrow();
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it("does not reopen after a reconnect callback becomes stale", async () => {
    const { connectSyncClient, disconnectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].emit("close", { code: 1006 });
    const [{ callback }] = [...timers.values()];

    disconnectSyncClient();
    callback();
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it.each([
    [4001, "disconnected-by-host"],
    [4003, "not-approved"],
  ])("handles host close code %i", async (code, expectedStatus) => {
    storage.set("tyep-sync-client-token-v1", "cached-token");
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].emit("close", { code });
    expect(window.__tyepSyncStatus).toBe(expectedStatus);
    expect(timers.size).toBe(0);
    if (code === 4003) expect(storage.has("tyep-sync-client-token-v1")).toBe(false);
  });

  it.each(["auth-rejected", "auth-required"])("clears credentials after %s", async (type) => {
    storage.set("tyep-sync-client-token-v1", "expired");
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].message({ type });
    expect(storage.has("tyep-sync-client-token-v1")).toBe(false);
    expect(window.__tyepSyncStatus).toBe("not-approved");
  });

  it("processes connected host snapshots and ignores malformed socket messages", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.message("null");
    expect(error).not.toHaveBeenCalled();
    socket.message(defaultSnapshot());
    expect(window.__tyepSyncStatus).toBe("connecting");
    socket.message("{");
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("handles snapshots without a signed-in user and omits optional staff data", async () => {
    const { applySyncSnapshot } = await importSync();
    const snapshot = defaultSnapshot({ shopStaff: undefined });
    await applySyncSnapshot(snapshot, false);
    expect(storage.has("tyep-shop-staff-v1")).toBe(false);
    expect(storage.get("tyep-catalog-v1")).toContain("menuItems");
  });

  it("handles malformed signed-in state without blocking snapshot application", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    session.set("tyep-auth-user", "{");
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot());
    expect(storage.has("tyep-orders-v2")).toBe(true);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("applies browser snapshots, acknowledges updates, and publishes change events", async () => {
    storage.set("tyep-sync-pending-v1", JSON.stringify({
      "catalog-sync": { updateId: "ack-me" },
      "tables-sync": { updateId: "keep-me" },
    }));
    const { applySyncSnapshot } = await importSync();
    const snapshot = defaultSnapshot({
      catalog: { menuItems: [{ id: "m1" }] },
      tables: ["R2"],
      shopStaff: [{ id: "s1" }],
      orders: [{ id: "o1" }],
      printerSettings: { cashier: "HL300" },
      ackUpdateId: "ack-me",
    });
    await applySyncSnapshot(snapshot);
    expect(JSON.parse(storage.get("tyep-sync-pending-v1"))).toEqual({ "tables-sync": { updateId: "keep-me" } });
    expect(JSON.parse(storage.get("tyep-catalog-v1"))).toEqual(snapshot.catalog);
    expect(JSON.parse(storage.get("tyep-tables-v1"))).toEqual(snapshot.tables);
    expect(JSON.parse(storage.get("tyep-shop-staff-v1"))).toEqual(snapshot.shopStaff);
    expect(JSON.parse(storage.get("tyep-orders-v2"))).toEqual(snapshot.orders);
    expect(JSON.parse(storage.get("tyep-printer-settings-v1"))).toEqual(snapshot.printerSettings);
    expect(window.dispatchEvent.mock.calls.map(([event]) => event.type)).toEqual([
      "tyep-orders-updated",
      "tyep-catalog-updated",
      "tyep-shop-staff-updated",
      "tyep-customers-updated",
      "tyep-printer-settings-updated",
      "tyep-sync-state-applied",
    ]);
  });

  it("announces a host app-version mismatch", async () => {
    class TestCustomEvent {
      constructor(type, options) {
        this.type = type;
        this.detail = options.detail;
      }
    }
    vi.stubGlobal("CustomEvent", TestCustomEvent);
    window.tyepDesktop = { getAppVersion: vi.fn().mockResolvedValue("2.3.4") };
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot({ appVersion: "2.4.0" }));
    expect(window.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({
      type: "tyep-sync-version",
      detail: { localVersion: "2.3.4", hostVersion: "2.4.0" },
    }));
    vi.unstubAllGlobals();
  });

  it("persists snapshots with Electron and leaves browser state unchanged when persistence fails", async () => {
    const persist = vi.fn().mockResolvedValue(undefined);
    window.tyepDesktop = { applySyncState: persist };
    const { applySyncSnapshot } = await importSync();
    const snapshot = defaultSnapshot({ catalog: { menuItems: ["host"] } });
    await applySyncSnapshot(snapshot);
    expect(persist).toHaveBeenCalledWith(snapshot);
    expect(storage.get("tyep-catalog-v1")).toContain("host");

    persist.mockRejectedValueOnce(new Error("disk full"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    storage.delete("tyep-catalog-v1");
    await applySyncSnapshot(snapshot);
    expect(storage.has("tyep-catalog-v1")).toBe(false);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("logs unsupported snapshots without mutating local data", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot({ type: "sync-state", version: 99 });
    expect(storage.has("tyep-catalog-v1")).toBe(false);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("signs out users removed from the host snapshot", async () => {
    session.set("tyep-auth-user", JSON.stringify({ username: "cashier", role: "Cashier" }));
    window.tyepDesktop = { signOut: vi.fn().mockResolvedValue(undefined) };
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot());
    expect(session.has("tyep-auth-user")).toBe(false);
    expect(window.tyepDesktop.signOut).toHaveBeenCalled();
    expect(window.location.reload).toHaveBeenCalled();
  });

  it.each([
    { enabled: false, mode: "client", host: "127.0.0.1", port: 4099 },
    { enabled: true, mode: "host", host: "127.0.0.1", port: 4099 },
    { enabled: true, mode: "client", host: "", port: 4099 },
  ])("does not queue shared updates when settings are not an active client", async (settings) => {
    storage.set("tyep-sync-settings-v1", JSON.stringify(settings));
    const { pushSharedDataToHost } = await importSync();
    await pushSharedDataToHost("tables-sync", { tables: ["R4"] });
    expect(storage.has("tyep-sync-pending-v1")).toBe(false);
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it("still reloads when the desktop bridge does not expose sign-out", async () => {
    session.set("tyep-auth-user", JSON.stringify({ username: "cashier", role: "Cashier" }));
    window.tyepDesktop = {};
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot());
    expect(session.has("tyep-auth-user")).toBe(false);
    expect(window.location.reload).toHaveBeenCalledOnce();
  });

  it("signs out when the host changes the signed-in username", async () => {
    session.set("tyep-auth-user", JSON.stringify({ username: "old-name", role: "Admin" }));
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot({
      users: [{ username: "new-name", originalUsername: "old-name", role: "Admin" }],
    }));
    expect(session.has("tyep-auth-user")).toBe(false);
    expect(window.location.reload).toHaveBeenCalled();
  });

  it("announces host version changes and tolerates bridge version errors", async () => {
    window.tyepDesktop = { getAppVersion: vi.fn().mockResolvedValue("2.3.4") };
    const { applySyncSnapshot } = await importSync();
    await applySyncSnapshot(defaultSnapshot({ appVersion: "2.3.5" }));
    expect(window.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({
      type: "tyep-sync-version",
      detail: { localVersion: "2.3.4", hostVersion: "2.3.5" },
    }));

    window.tyepDesktop.getAppVersion.mockRejectedValueOnce(new Error("version unavailable"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await applySyncSnapshot(defaultSnapshot({ appVersion: "2.3.5" }));
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("does not apply client-only behavior to standalone or host settings", async () => {
    window.tyepDesktop = { syncOrders: vi.fn().mockResolvedValue(undefined) };
    const { setSyncSettings, pushOrdersToHost, pushSharedDataToHost } = await importSync();
    await setSyncSettings({ enabled: true, mode: "host" });
    await pushOrdersToHost([{ id: "host-order" }]);
    await pushSharedDataToHost("catalog-sync", { catalog: {} });
    expect(window.tyepDesktop.syncOrders).toHaveBeenCalledWith([{ id: "host-order" }]);
    expect(FakeSocket.instances).toHaveLength(0);
    expect(storage.has("tyep-sync-pending-v1")).toBe(false);
  });

  it("does not queue disabled, host-without-bridge, or hostless client updates", async () => {
    const { pushOrdersToHost, pushSharedDataToHost } = await importSync();
    await pushOrdersToHost([{ id: "disabled" }]);
    await pushSharedDataToHost("catalog-sync", {});
    storage.set("tyep-sync-settings-v1", JSON.stringify({ enabled: true, mode: "host" }));
    await pushOrdersToHost([{ id: "no-bridge" }]);
    storage.set("tyep-sync-settings-v1", JSON.stringify({ enabled: true, mode: "client", host: "" }));
    await pushSharedDataToHost("catalog-sync", {});
    expect(storage.has("tyep-sync-pending-v1")).toBe(false);
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it("clears reconnect state and closes only sockets that are not closing", async () => {
    const { setSyncSettings, disconnectSyncClient } = await importSync();
    await setSyncSettings(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.readyState = FakeSocket.CLOSING;
    disconnectSyncClient();
    expect(socket.close).not.toHaveBeenCalled();
    expect(window.clearTimeout).not.toHaveBeenCalled();
    disconnectSyncClient();
    expect(window.__tyepSyncSocket).toBeNull();
  });

  it("closes a connecting socket and opens a new connection after a disconnect", async () => {
    const { setSyncSettings, pushOrdersToHost, disconnectSyncClient } = await importSync();
    await setSyncSettings(connectSettings);
    const firstSocket = FakeSocket.instances[0];
    firstSocket.emit("close", { code: 1006 });
    await pushOrdersToHost([{ id: "after-disconnect" }]);
    expect(FakeSocket.instances).toHaveLength(2);
    disconnectSyncClient();
    expect(FakeSocket.instances[1].close).toHaveBeenCalled();
  });

  it("logs and contains settings and push failures", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    window.tyepDesktop = {
      setSyncSettings: vi.fn().mockRejectedValue(new Error("save failed")),
      syncOrders: vi.fn().mockRejectedValue(new Error("sync failed")),
    };
    const { setSyncSettings, pushOrdersToHost, pushSharedDataToHost } = await importSync();
    await expect(setSyncSettings({ enabled: true, mode: "host" })).rejects.toThrow("save failed");
    await pushOrdersToHost([{ id: "1" }]);
    await pushSharedDataToHost("catalog-sync", {});
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("reconnects after an unexpected close but stops after host revocation", async () => {
    const { connectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.emit("close", { code: 1006 });
    expect(window.__tyepSyncStatus).toBe("disconnected");
    expect([...timers.values()][0].delay).toBe(1000);

    connectSyncClient(connectSettings);
    const secondSocket = FakeSocket.instances.at(-1);
    secondSocket.emit("close", { code: 4001 });
    expect(window.__tyepSyncStatus).toBe("disconnected-by-host");
    expect(timers.size).toBe(1);
  });

  it("does not schedule duplicate reconnect timers and retries with backoff", async () => {
    const { setSyncSettings } = await importSync();
    await setSyncSettings(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.emit("close", { code: 1006 });
    socket.emit("close", { code: 1006 });
    expect(timers.size).toBe(1);
    expect([...timers.values()][0].delay).toBe(1000);
    const [{ callback }] = [...timers.values()];
    callback();
    expect(FakeSocket.instances).toHaveLength(2);
    FakeSocket.instances[1].emit("close", { code: 1006 });
    expect([...timers.values()][0].delay).toBe(1000);
  });

  it("clears credentials on host rejection and cancels reconnect timers on disconnect", async () => {
    const { connectSyncClient, disconnectSyncClient } = await importSync();
    connectSyncClient(connectSettings);
    FakeSocket.instances[0].emit("close", { code: 4003 });
    expect(window.__tyepSyncStatus).toBe("not-approved");
    expect(storage.has("tyep-sync-client-token-v1")).toBe(false);
    disconnectSyncClient();
    expect(window.__tyepSyncStatus).toBe("disconnected");
    expect(timers.size).toBe(0);
  });

  it("retries after constructor errors and prevents duplicate active connections", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { connectSyncClient } = await importSync();
    FakeSocket.throwOnCreate = true;
    connectSyncClient(connectSettings);
    expect(error).toHaveBeenCalled();
    expect(timers.size).toBe(1);
    FakeSocket.throwOnCreate = false;
    connectSyncClient(connectSettings);
    connectSyncClient(connectSettings);
    expect(FakeSocket.instances).toHaveLength(1);
    error.mockRestore();
  });

  it("warns on socket errors and ignores sync snapshots until authorized", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { setSyncSettings } = await importSync();
    await setSyncSettings(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.emit("error");
    socket.message(defaultSnapshot());
    expect(warning).toHaveBeenCalled();
    expect(storage.has("tyep-orders-v2")).toBe(false);
    warning.mockRestore();
  });

  it("applies a host snapshot received on an authorized socket", async () => {
    const { setSyncSettings } = await importSync();
    await setSyncSettings(connectSettings);
    const socket = FakeSocket.instances[0];
    socket.message({ type: "sync-authorized" });
    socket.message(defaultSnapshot({ orders: [{ id: "host-order" }] }));
    await vi.waitFor(() => expect(storage.get("tyep-orders-v2")).toContain("host-order"));
  });

  it("disconnects when client sync settings are disabled or incomplete", async () => {
    const { setSyncSettings, connectSyncClient } = await importSync();
    await setSyncSettings(connectSettings);
    const socket = FakeSocket.instances[0];
    connectSyncClient({ enabled: true, mode: "client", host: "" });
    expect(socket.close).toHaveBeenCalled();
    expect(FakeSocket.instances).toHaveLength(1);
    await setSyncSettings({ enabled: false, mode: "client", host: "127.0.0.1" });
    expect(FakeSocket.instances).toHaveLength(1);
  });
});
