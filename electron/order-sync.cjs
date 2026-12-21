const orderId = (order) => order?.id === undefined || order?.id === null
    ? null
    : String(order.id);

const parseTimestamp = (value) => {
    const timestamp = Date.parse(value || "");
    return Number.isFinite(timestamp) ? timestamp : 0;
};

const hasOrderSequence = (order) => Number.isSafeInteger(order?.hostOrderSequence)
    && order.hostOrderSequence > 0;

const compareByHostPosition = (left, right) => {
    const timestampDifference = parseTimestamp(right.hostCreatedAt || right.createdAt)
        - parseTimestamp(left.hostCreatedAt || left.createdAt);
    if (timestampDifference) return timestampDifference;

    const sequenceDifference = (Number(right.hostOrderSequence) || 0)
        - (Number(left.hostOrderSequence) || 0);
    if (sequenceDifference) return sequenceDifference;

    return String(left.id ?? "").localeCompare(String(right.id ?? ""));
};

const sortOrdersByHostPosition = (orders) => [...orders].sort(compareByHostPosition);

const positionOrdersForHost = (currentOrders, nextOrders, hostNow = new Date().toISOString()) => {
    let highestSequence = 0;

    for (const order of currentOrders) {
        if (hasOrderSequence(order)) highestSequence = Math.max(highestSequence, order.hostOrderSequence);
    }

    const legacyOrders = currentOrders.filter((order) => !hasOrderSequence(order));
    const sequenceByLegacyId = new Map();
    legacyOrders.forEach((order, index) => {
        const id = orderId(order);
        if (id !== null) {
            sequenceByLegacyId.set(id, highestSequence + legacyOrders.length - index);
        }
    });
    highestSequence += legacyOrders.length;

    const positionedCurrent = new Map();
    for (const order of currentOrders) {
        const id = orderId(order);
        if (id === null) continue;
        const legacySequence = sequenceByLegacyId.get(id);
        positionedCurrent.set(id, {
            ...order,
            hostCreatedAt: order.hostCreatedAt || order.createdAt || hostNow,
            hostOrderSequence: hasOrderSequence(order) ? order.hostOrderSequence : legacySequence,
        });
    }

    const positioned = new Array(nextOrders.length);
    for (let index = nextOrders.length - 1; index >= 0; index -= 1) {
        const order = nextOrders[index];
        const id = orderId(order);
        const current = id === null ? null : positionedCurrent.get(id);
        if (current) {
            positioned[index] = {
                ...order,
                hostCreatedAt: current.hostCreatedAt,
                hostOrderSequence: current.hostOrderSequence,
            };
            continue;
        }

        highestSequence += 1;
        positioned[index] = {
            ...order,
            hostCreatedAt: hostNow,
            hostOrderSequence: highestSequence,
        };
    }

    return sortOrdersByHostPosition(positioned);
};

const mergeClientOrders = (currentOrders, incomingOrders, deletedOrderIds = [], hostNow = new Date().toISOString()) => {
    const deletedIds = new Set(deletedOrderIds.map(String));
    const currentById = new Map(
        currentOrders
            .filter((order) => orderId(order) !== null)
            .map((order) => [orderId(order), order]),
    );
    const mergedById = new Map();

    for (const order of currentOrders) {
        const id = orderId(order);
        if (id !== null && !deletedIds.has(id)) mergedById.set(id, order);
    }

    for (const order of incomingOrders) {
        const id = orderId(order);
        if (id === null || deletedIds.has(id)) continue;

        const current = currentById.get(id);
        if (!current) {
            mergedById.set(id, order);
            continue;
        }

        const incomingVersion = parseTimestamp(order.updatedAt || order.createdAt);
        const currentVersion = parseTimestamp(current.updatedAt || current.createdAt);
        const latest = incomingVersion > currentVersion ? order : current;
        mergedById.set(id, {
            ...latest,
            hostCreatedAt: current.hostCreatedAt,
            hostOrderSequence: current.hostOrderSequence,
        });
    }

    const ordersWithoutId = currentOrders.filter((order) => orderId(order) === null);
    return positionOrdersForHost(
        currentOrders,
        [...mergedById.values(), ...ordersWithoutId],
        hostNow,
    );
};

module.exports = {
    mergeClientOrders,
    positionOrdersForHost,
    sortOrdersByHostPosition,
};
