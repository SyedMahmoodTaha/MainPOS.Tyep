export const toPaise = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.round((number + (number < 0 ? -Number.EPSILON : Number.EPSILON)) * 100);
};

export const paiseToRupees = (paise) => Number((Number(paise) || 0) / 100);

export const getCartLineTotal = (item) => {
    if (item?.lineTotal !== undefined && item?.lineTotal !== null && Number.isFinite(Number(item.lineTotal))) {
        return Math.max(0, Number(item.lineTotal));
    }
    return Math.max(0, Number(item?.price) || 0) * Math.max(0, Number(item?.quantity) || 0);
};

export const calculateBill = ({
    cart = [],
    deliveryCharge = 0,
    parcelCharge = 0,
    discount = 0,
} = {}) => {
    const subtotalPaise = (Array.isArray(cart) ? cart : []).reduce((sum, item) => {
        const quantity = Math.max(0, Number(item?.quantity) || 0);
        const pricePaise = Math.max(0, toPaise(item?.price));
        const lineTotalPaise = item?.lineTotal !== undefined && item?.lineTotal !== null
            && Number.isFinite(Number(item.lineTotal))
            ? Math.max(0, toPaise(item.lineTotal))
            : quantity * pricePaise;
        return sum + lineTotalPaise;
    }, 0);
    const deliveryPaise = Math.max(0, toPaise(deliveryCharge));
    const parcelPaise = Math.max(0, toPaise(parcelCharge));
    const discountPaise = Math.max(0, toPaise(discount));
    const totalPaise = Math.max(0, subtotalPaise + deliveryPaise + parcelPaise - discountPaise);
    return {
        subtotalPaise,
        deliveryPaise,
        parcelPaise,
        discountPaise,
        totalPaise,
        subtotal: paiseToRupees(subtotalPaise),
        deliveryCharge: paiseToRupees(deliveryPaise),
        parcelCharge: paiseToRupees(parcelPaise),
        discount: paiseToRupees(discountPaise),
        total: paiseToRupees(totalPaise),
    };
};
