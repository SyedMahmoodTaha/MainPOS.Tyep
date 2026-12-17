import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

describe("I data safety", () => {
  it("writes 5000 orders in a transaction and survives a backup restore", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tyep-data-"));
    const databasePath = path.join(directory, "test.sqlite");
    const db = new Database(databasePath);
    db.exec("CREATE TABLE orders (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
    const insert = db.prepare("INSERT INTO orders(id,payload) VALUES (?,?)");
    const transaction = db.transaction((count) => {
      for (let index = 0; index < count; index += 1) {
        insert.run(`order-${index}`, JSON.stringify({ id: `order-${index}`, total: index }));
      }
    });
    transaction(5000);
    expect(db.prepare("SELECT COUNT(*) AS count FROM orders").get().count).toBe(5000);
    const backupPath = path.join(directory, "backup.sqlite");
    fs.copyFileSync(databasePath, backupPath);
    db.close();
    const restored = new Database(backupPath, { readonly: true });
    expect(restored.prepare("SELECT COUNT(*) AS count FROM orders").get().count).toBe(5000);
    restored.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
});
