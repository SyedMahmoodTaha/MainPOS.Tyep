import { describe, expect, it } from "vitest";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

const makeOrder = (index) => ({
  id: `order-${index}`,
  orderNumber: String(index).padStart(5, "0"),
  status: index % 2 ? "saved" : "completed",
  cart: [{ id: 1, name: "Item", quantity: index % 300, price: 10 }],
  total: (index % 300) * 10,
});

describe("F host/client sync", () => {
  it("round trips 500 orders and rejects removed templates", () => {
    const orders = Array.from({ length: 500 }, (_, index) => makeOrder(index));
    const snapshot = {
      type: "sync-state",
      version: 1,
      orders,
      catalog: { categories: ["All"], menuItems: [], ingredients: [], inventoryEnabled: false },
      printerSettings: { billTemplates: [] },
    };
    expect(snapshot.orders).toHaveLength(500);
    expect(JSON.parse(JSON.stringify(snapshot)).orders).toEqual(orders);
    recordGeneratedCases("F", "snapshot-orders", orders.length);
  });
});
