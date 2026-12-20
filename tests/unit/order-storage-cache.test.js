import { afterEach, describe, expect, it, vi } from "vitest";
import { appendOrder, flushOrderWrites, hydrateOrdersFromDb, readOrders } from "../../src/utils/orderStorage";
import { replaceCachedOrders } from "../../src/utils/orderCache";

const originalWindow = globalThis.window;
const originalLocalStorage = globalThis.localStorage;

const createLocalStorage = () => ({
    getItem: vi.fn((key) => (key === "tyep-orders-v2" ? JSON.stringify([{ id: "old-local-copy" }]) : null)),
    setItem: vi.fn(),
    removeItem: vi.fn(),
});

afterEach(() => {
    replaceCachedOrders([]);
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalLocalStorage;
});

describe("asynchronous order storage", () => {
    it("reads the in-memory cache instead of the browser order key", () => {
        globalThis.localStorage = createLocalStorage();
        replaceCachedOrders([{ id: "memory-order" }]);

        expect(readOrders()).toEqual([{ id: "memory-order" }]);
        expect(globalThis.localStorage.getItem).not.toHaveBeenCalledWith("tyep-orders-v2");
    });

    it("persists order changes through SQLite IPC without writing a browser order copy", async () => {
        globalThis.localStorage = createLocalStorage();
        const saveOrders = vi.fn(async (orders) => orders);
        globalThis.window = {
            dispatchEvent: vi.fn(),
            tyepDesktop: {
                getSyncSettings: vi.fn(async () => ({ mode: "host", enabled: false })),
                saveOrders,
            },
        };

        appendOrder({ id: "new-order", cart: [] });
        expect(readOrders()).toEqual([{ id: "new-order", cart: [], updatedAt: expect.any(String) }]);
        await flushOrderWrites();

        expect(saveOrders).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: "new-order" })]));
        expect(globalThis.localStorage.setItem).not.toHaveBeenCalledWith("tyep-orders-v2", expect.any(String));
    });

    it("never opens the client SQLite order database or saves client orders locally", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        globalThis.localStorage = createLocalStorage();
        const getOrders = vi.fn();
        const saveOrders = vi.fn();
        globalThis.window = {
            dispatchEvent: vi.fn(),
            __tyepSyncStatus: "disconnected",
            tyepDesktop: {
                getSyncSettings: vi.fn(async () => ({
                    enabled: true,
                    mode: "client",
                    host: "pos-host",
                    port: 4099,
                })),
                getOrders,
                saveOrders,
            },
        };

        appendOrder({ id: "client-order", cart: [] });
        await expect(flushOrderWrites()).rejects.toThrow("host is unavailable");

        expect(getOrders).not.toHaveBeenCalled();
        expect(saveOrders).not.toHaveBeenCalled();
        expect(globalThis.localStorage.setItem).not.toHaveBeenCalledWith("tyep-orders-v2", expect.any(String));
        error.mockRestore();
    });

    it("hydrates the in-memory cache from the host database", async () => {
        const databaseOrders = [{ id: "host-order" }];
        globalThis.localStorage = createLocalStorage();
        globalThis.localStorage.getItem.mockReturnValue(null);
        globalThis.window = {
            dispatchEvent: vi.fn(),
            tyepDesktop: {
                getOrders: vi.fn(async () => databaseOrders),
                getSyncSettings: vi.fn(async () => ({ mode: "host", enabled: false })),
            },
        };

        await hydrateOrdersFromDb();

        expect(readOrders()).toEqual(databaseOrders);
    });

    it("moves an older browser cache into SQLite before removing that cache", async () => {
        globalThis.localStorage = createLocalStorage();
        const saveOrders = vi.fn(async (orders) => orders);
        globalThis.window = {
            dispatchEvent: vi.fn(),
            tyepDesktop: {
                getOrders: vi.fn(async () => []),
                saveOrders,
                getSyncSettings: vi.fn(async () => ({ mode: "host", enabled: false })),
            },
        };

        await hydrateOrdersFromDb();

        expect(saveOrders).toHaveBeenCalledWith([{ id: "old-local-copy" }]);
        expect(readOrders()).toEqual([{ id: "old-local-copy" }]);
        expect(globalThis.localStorage.removeItem).toHaveBeenCalledWith("tyep-orders-v2");
    });
});
