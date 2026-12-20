import { describe, expect, it } from "vitest";
import {
    getOrderMenuOptions,
    getPasteLineTotal,
    getPasteLineUnitPrice,
    getSuggestedPriceChoice,
    matchOrderItemToMenu,
    parsePasteOrders,
} from "../../src/utils/pasteOrder.js";

describe("WhatsApp order parsing", () => {
    it("reads delivery details, plus signs, quantities, prices, and a chef note", () => {
        const [order] = parsePasteOrders(`Hello Lassi Shop! I'd like to order:

1 × Veg Cheese Burger + Fries + Cold Drink · ₹160
   Chef note: Make the fries masala
1 × Chicken Cheese Burger + Fries + Cold Drink(small) · ₹190
1 × 3 Veg Burger + 1 Fries+ 3 Cold Drink(small) · ₹390

Order type: Delivery
Name: Taha
Phone: +91 720 458 4680
Address: Nr AMS Function Hall`);

        expect(order).toMatchObject({
            orderType: "Delivery",
            orderDetails: {
                customerName: "Taha",
                phone: "7204584680",
                address: "Nr AMS Function Hall",
            },
        });
        expect(order.items).toHaveLength(3);
        expect(order.items[0]).toMatchObject({
            quantity: 1,
            name: "Veg Cheese Burger + Fries + Cold Drink",
            messagePrice: 160,
            note: "Make the fries masala",
        });
        expect(order.items[2].name).toBe("3 Veg Burger + 1 Fries+ 3 Cold Drink(small)");
    });

    it("accepts loose casing, spacing, x, Rs, and pickup as takeaway", () => {
        const [order] = parsePasteOrders(`hello   lassi shop!

  2   x   Veg Cheese Burger + Fries · Rs. 320
order   type:   pickup
name: Taha
phone: 720 458 4680`);

        expect(order.orderType).toBe("Takeaway");
        expect(order.orderDetails.phone).toBe("7204584680");
        expect(order.items[0]).toMatchObject({ quantity: 2, messagePrice: 320 });
    });

    it("keeps adjacent greetings as separate orders and accepts an optional customer total", () => {
        const orders = parsePasteOrders(`Hello Lassi Shop!
1 x First item · 50
Order type: Dine-in
Total: ₹50
Hello Lassi Shop!
1 x Second item · 75
Order type: Takeaway`);

        expect(orders).toHaveLength(2);
        expect(orders[0]).toMatchObject({ orderType: "Table", declaredTotal: 50 });
        expect(orders[1].items[0].name).toBe("Second item");
    });
});

describe("pasted item matching and price interpretation", () => {
    const options = getOrderMenuOptions([
        { id: 1, name: "Veg Cheese Burger", price: 150, variations: [] },
        { id: 2, name: "Veg Cheese Burgeer", price: 140, variations: [] },
    ]);

    it("matches exact names case-insensitively and ignores repeated spaces", () => {
        expect(matchOrderItemToMenu("  VEG   CHEESE BURGER ", options)).toMatchObject({
            status: "exact",
            match: { productId: 1 },
        });
    });

    it("accepts a clear small typo but leaves tied guesses unmatched", () => {
        expect(matchOrderItemToMenu("Veg Cheese Burgr", options).status).toBe("close");
        expect(matchOrderItemToMenu("Veg Cheese Burgre", [
            { ...options[0], name: "Veg Cheese Burgre A" },
            { ...options[0], key: "another", name: "Veg Cheese Burgre B" },
        ]).status).toBe("custom");
    });

    it("uses the matching POS price to infer whether a multi-quantity message price is a line total", () => {
        const item = { quantity: 2, messagePrice: 300, match: options[0] };
        expect(getSuggestedPriceChoice(item)).toBe("message-line");
        expect(getPasteLineUnitPrice({ ...item, priceChoice: "message-line" })).toBe(150);
        expect(getPasteLineUnitPrice({ ...item, priceChoice: "pos" })).toBe(150);
    });

    it("keeps a line total exact when the unit price has a fractional paise", () => {
        const item = { quantity: 3, sourceQuantity: 3, messagePrice: 100, priceChoice: "message-line" };
        expect(getPasteLineUnitPrice(item)).toBeCloseTo(33.3333);
        expect(getPasteLineTotal(item)).toBe(100);
        expect(getPasteLineTotal({ ...item, quantity: 2 })).toBe(66.67);
    });
});
