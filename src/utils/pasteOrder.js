const normalizeProductName = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

const editDistance = (left, right) => {
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
        const current = [leftIndex];
        for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
            current[rightIndex] = Math.min(
                previous[rightIndex] + 1,
                current[rightIndex - 1] + 1,
                previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
            );
        }
        previous = current;
    }
    return previous[right.length];
};

const parseOrderType = (value) => {
    const type = String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (type === "delivery") return "Delivery";
    if (["takeaway", "take away", "pickup", "pick up"].includes(type)) return "Takeaway";
    if (["dine-in", "dine in", "dinein"].includes(type)) return "Table";
    return "";
};

const parsePhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
};

const parsePrice = (value) => {
    const amount = Number(String(value || "").replace(/,/g, ""));
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

const parsePasteOrderChunk = (text, orderIndex) => {
    const order = {
        orderType: "",
        orderDetails: {},
        items: [],
        declaredTotal: null,
    };

    for (const line of String(text || "").split(/\r?\n/)) {
        const chefNote = line.match(/^\s*chef\s+note\s*:\s*(.*)$/i);
        if (chefNote) {
            const previousItem = order.items.at(-1);
            if (previousItem) previousItem.note = chefNote[1].trim();
            continue;
        }

        const field = line.match(/^\s*(order\s+type|name|phone|address|(?:order\s+)?total)\s*:\s*(.*)$/i);
        if (field) {
            const key = field[1].toLowerCase().replace(/\s+/g, " ");
            if (key === "order type") order.orderType = parseOrderType(field[2]);
            else if (key === "name") order.orderDetails.customerName = field[2].trim();
            else if (key === "phone") order.orderDetails.phone = parsePhone(field[2]);
            else if (key === "address") order.orderDetails.address = field[2].trim();
            else order.declaredTotal = parsePrice(field[2].replace(/^(?:₹|rs\.?\s*)/i, ""));
            continue;
        }

        const itemLine = line.match(/^\s*(\d+)\s*(?:×|x)\s*(.*?)\s*·\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d{1,2})?)\s*$/i);
        if (!itemLine) continue;
        const quantity = Number(itemLine[1]);
        const name = itemLine[2].trim();
        const messagePrice = parsePrice(itemLine[3]);
        if (!Number.isSafeInteger(quantity) || quantity <= 0 || !name || messagePrice === null) continue;
        order.items.push({
            id: `paste-${orderIndex}-${order.items.length}`,
            name,
            quantity,
            sourceQuantity: quantity,
            messagePrice,
            note: "",
            priceChoice: "message-line",
            match: null,
        });
    }

    if (order.orderDetails.phone) order.orderDetails.phone = parsePhone(order.orderDetails.phone);
    return order;
};

export const parsePasteOrders = (text) => {
    const source = String(text || "");
    const starts = [];
    const greeting = /hello\s+lassi\s+shop\s*!/ig;
    let match;
    while ((match = greeting.exec(source))) starts.push(match.index);

    const chunks = starts.length
        ? starts.map((start, index) => source.slice(start, starts[index + 1] ?? source.length))
        : [source];

    return chunks
        .map((chunk, index) => parsePasteOrderChunk(chunk, index))
        .filter((order) => order.items.length > 0);
};

export const getOrderMenuOptions = (menuItems) => (Array.isArray(menuItems) ? menuItems : []).flatMap((menuItem) => {
    const variations = Array.isArray(menuItem.variations) ? menuItem.variations : [];
    if (!variations.length) {
        return [{
            key: `${menuItem.id}:base`,
            productId: menuItem.id,
            variationName: "",
            name: String(menuItem.name || ""),
            price: Number(menuItem.price) || 0,
            menuItem,
        }];
    }
    return variations.map((variation) => ({
        key: `${menuItem.id}:${variation.name}`,
        productId: menuItem.id,
        variationName: String(variation.name || ""),
        name: `${menuItem.name} - ${variation.name}`,
        price: Number(variation.price) || 0,
        menuItem,
    }));
});

export const matchOrderItemToMenu = (name, options) => {
    const normalizedName = normalizeProductName(name);
    if (!normalizedName) return { match: null, status: "custom" };
    const candidates = Array.isArray(options) ? options : [];
    const exact = candidates.find((option) => normalizeProductName(option.name) === normalizedName);
    if (exact) return { match: exact, status: "exact" };
    if (normalizedName.length < 8) return { match: null, status: "custom" };

    const maxDistance = Math.min(2, Math.max(1, Math.round(normalizedName.length * 0.08)));
    let closest = null;
    let closestDistance = Infinity;
    let tied = false;
    for (const option of candidates) {
        const candidateName = normalizeProductName(option.name);
        if (Math.abs(candidateName.length - normalizedName.length) > maxDistance) continue;
        const distance = editDistance(normalizedName, candidateName);
        if (distance < closestDistance) {
            closest = option;
            closestDistance = distance;
            tied = false;
        } else if (distance === closestDistance) {
            tied = true;
        }
    }

    return closest && !tied && closestDistance <= maxDistance
        ? { match: closest, status: "close" }
        : { match: null, status: "custom" };
};

export const getSuggestedPriceChoice = (item, match = item.match) => {
    const sourceQuantity = item.sourceQuantity || item.quantity;
    if (match && sourceQuantity > 1) {
        if (Math.abs(item.messagePrice - match.price * sourceQuantity) < 0.01) return "message-line";
        if (Math.abs(item.messagePrice - match.price) < 0.01) return "message-each";
    }
    return "message-line";
};

export const getPasteLineUnitPrice = (item) => {
    if (item.priceChoice === "pos" && item.match) return item.match.price;
    if (item.priceChoice === "message-each") return item.messagePrice;
    const sourceQuantity = item.sourceQuantity || item.quantity;
    return sourceQuantity > 0 ? item.messagePrice / sourceQuantity : 0;
};

export const getPasteLineTotal = (item) => {
    const sourceQuantity = item.sourceQuantity || item.quantity;
    if (item.priceChoice === "message-line" && item.quantity === sourceQuantity) return item.messagePrice;
    const total = getPasteLineUnitPrice(item) * item.quantity;
    return Math.round((total + Number.EPSILON) * 100) / 100;
};
