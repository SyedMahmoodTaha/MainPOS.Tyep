import { describe, expect, it } from "vitest";
import {
  mergeClientOrders,
  positionOrdersForHost,
} from "../../electron/order-sync.cjs";

describe("host order ordering", () => {
  it("keeps a batch of new orders in newest-first order", () => {
    const positioned = positionOrdersForHost([], [
      { id: "newest", createdAt: "2026-12-19T10:06:00.000Z" },
      { id: "older", createdAt: "2026-12-19T10:05:00.000Z" },
    ], "2026-12-19T10:07:00.000Z");

    expect(positioned.map((order) => order.id)).toEqual(["newest", "older"]);
    expect(positioned.map((order) => order.hostOrderSequence)).toEqual([2, 1]);
  });

  it("keeps host orders when a client syncs and preserves existing order positions", () => {
    const currentOrders = [{
      id: "host-order",
      createdAt: "2026-12-19T10:00:00.000Z",
      updatedAt: "2026-12-19T10:00:00.000Z",
      hostCreatedAt: "2026-12-19T10:00:00.000Z",
      hostOrderSequence: 1,
      total: 10,
    }];
    const incomingOrders = [
      {
        id: "client-order",
        createdAt: "2026-12-19T10:05:00.000Z",
        updatedAt: "2026-12-19T10:05:00.000Z",
        total: 20,
      },
      {
        ...currentOrders[0],
        updatedAt: "2026-12-19T10:06:00.000Z",
        total: 15,
      },
    ];

    const merged = mergeClientOrders(
      currentOrders,
      incomingOrders,
      [],
      "2026-12-19T10:07:00.000Z",
    );

    expect(merged.map((order) => order.id)).toEqual(["client-order", "host-order"]);
    expect(merged[0]).toMatchObject({
      hostCreatedAt: "2026-12-19T10:07:00.000Z",
      hostOrderSequence: 2,
    });
    expect(merged[1]).toMatchObject({
      total: 15,
      hostCreatedAt: "2026-12-19T10:00:00.000Z",
      hostOrderSequence: 1,
    });
  });

  it("keeps order positions unchanged on edits and ignores client-supplied positions", () => {
    const currentOrders = [
      {
        id: "older",
        createdAt: "2026-12-19T09:00:00.000Z",
        hostCreatedAt: "2026-12-19T09:00:00.000Z",
        hostOrderSequence: 4,
      },
      {
        id: "newer",
        createdAt: "2026-12-19T10:00:00.000Z",
        hostCreatedAt: "2026-12-19T10:00:00.000Z",
        hostOrderSequence: 5,
      },
    ];
    const nextOrders = [
      { ...currentOrders[0], updatedAt: "2026-12-19T11:00:00.000Z" },
      currentOrders[1],
      {
        id: "new-client-order",
        createdAt: "2026-12-19T10:30:00.000Z",
        hostCreatedAt: "2099-01-01T00:00:00.000Z",
        hostOrderSequence: 999,
      },
    ];

    const positioned = positionOrdersForHost(
      currentOrders,
      nextOrders,
      "2026-12-19T11:01:00.000Z",
    );

    expect(positioned.map((order) => order.id)).toEqual(["new-client-order", "newer", "older"]);
    expect(positioned[0]).toMatchObject({
      hostCreatedAt: "2026-12-19T11:01:00.000Z",
      hostOrderSequence: 6,
    });
    expect(positioned[2]).toMatchObject({
      hostCreatedAt: "2026-12-19T09:00:00.000Z",
      hostOrderSequence: 4,
      updatedAt: "2026-12-19T11:00:00.000Z",
    });
  });
});
