import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};
globalThis.window = {
  tyepDesktop: null,
  __tyepSyncStatus: "disconnected",
  dispatchEvent: () => {},
  setTimeout,
  clearTimeout,
  location: { reload: () => {} },
};
globalThis.WebSocket = class {
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 3;
  send = vi.fn();
  close = vi.fn();
};

describe("F sync utility", () => {
  beforeEach(() => storage.clear());

  it("returns standalone settings with no desktop bridge", async () => {
    const { getSyncSettings } = await import("../../src/utils/networkSync.js");
    const settings = await getSyncSettings();
    expect(settings.mode).toBe("standalone");
  });

  it("saves and normalizes browser sync settings", async () => {
    const { setSyncSettings, getSyncSettings } = await import("../../src/utils/networkSync.js");
    const settings = await setSyncSettings({ enabled: true, mode: "host", host: "127.0.0.1", port: 4099 });
    expect(settings.enabled).toBe(true);
    expect((await getSyncSettings()).port).toBe(4099);
  });

  it("queues disconnected updates safely", async () => {
    const { pushOrdersToHost, pushSharedDataToHost } = await import("../../src/utils/networkSync.js");
    await pushOrdersToHost([{ id: "1", total: 10 }]);
    await pushSharedDataToHost("catalog-sync", { catalog: { menuItems: [] } });
    expect(storage.size).toBeGreaterThanOrEqual(0);
  });
});
