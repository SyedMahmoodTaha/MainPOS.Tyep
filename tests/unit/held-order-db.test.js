import { afterAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
    getHeldOrdersFromDb,
    initializeDatabase,
    listDbTables,
    saveHeldOrdersToDb,
    closeDatabase,
} from "../../electron/db-core.cjs";

const originalUserData = process.env.TYEP_USER_DATA;
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "tyep-held-orders-"));
const paths = { appData: temporaryDirectory, userData: path.join(temporaryDirectory, "userData") };
const app = {
    getPath: (name) => paths[name],
    setPath: (name, value) => { paths[name] = value; },
};

afterAll(() => {
    closeDatabase();
    if (originalUserData === undefined) delete process.env.TYEP_USER_DATA;
    else process.env.TYEP_USER_DATA = originalUserData;
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

describe("SQLite held-order storage", () => {
    it("stores held orders in the existing settings table without changing the schema", () => {
        delete process.env.TYEP_USER_DATA;
        initializeDatabase(app);
        const tablesBefore = listDbTables(app);
        const heldOrders = [{ id: 101, orderType: "Table", cart: [{ id: "item", quantity: 1 }] }];

        expect(saveHeldOrdersToDb(app, heldOrders)).toEqual(heldOrders);
        expect(getHeldOrdersFromDb(app)).toEqual(heldOrders);
        expect(listDbTables(app)).toEqual(tablesBefore);
    });

    it("rejects malformed or oversized data without overwriting the saved orders", () => {
        const heldOrders = [{ id: 101, orderType: "Table", cart: [{ id: "item", quantity: 1 }] }];
        saveHeldOrdersToDb(app, heldOrders);

        expect(() => saveHeldOrdersToDb(app, [{ id: "bad", cart: "not a list" }])).toThrow(/invalid shape/i);
        expect(() => saveHeldOrdersToDb(app, Array.from({ length: 501 }, (_, id) => ({ id, cart: [] })))).toThrow(/500 orders/i);
        expect(getHeldOrdersFromDb(app)).toEqual(heldOrders);
    });
});
