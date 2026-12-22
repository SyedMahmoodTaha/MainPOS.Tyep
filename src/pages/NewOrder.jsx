import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FaBagShopping, FaChevronDown, FaChevronUp, FaClockRotateLeft, FaTrashCan } from "react-icons/fa6";
import { FaRegStickyNote } from "react-icons/fa";
import { MdDeliveryDining, MdOutlineTableBar } from "react-icons/md";
import { Link, useLocation, useNavigate } from "react-router-dom";
import MenuItemCard from "../components/orders/MenuItemCard";
import CurrentOrderItems from "../components/orders/CurrentOrderItems";
import PasteOrderPreview from "../components/orders/PasteOrderPreview";
import BackButton from "../components/shared/BackButton";
import { appendOrder, flushOrderWrites, getNextBillNumber, getNextTokenNumber, printOrder, readOrders, recordKotPrint, updateOrder } from "../utils/orderStorage";
import { getSyncSettings, pushHeldOrdersToHost } from "../utils/networkSync";
import { readCachedHeldOrders, replaceCachedHeldOrders, saveHeldOrdersToDb } from "../utils/heldOrderStorage";
import { replaceCachedOrders } from "../utils/orderCache";
import { readCatalog, readCatalogAsync, readTables, readTablesAsync } from "../utils/catalog";
import { getCustomerByPhone, getCustomerId, normalizeCustomerPhone } from "../utils/customers";
import { createDeliveryDispatch, getFrequentlyUsedItems, ORDER_SCHEMA_VERSION } from "../utils/orderModel";
import { calculateBill, toPaise } from "../utils/billMath";
import {
    getOrderMenuOptions,
    getPasteLineTotal,
    getPasteLineUnitPrice,
    getSuggestedPriceChoice,
    matchOrderItemToMenu,
    parsePasteOrders,
} from "../utils/pasteOrder";
import { measureNextPaint } from "../utils/devPerfProbe";
import { getInteractionOrigin, notifyUser, showUndoToast } from "../utils/interactions";
const orderCharges = { Parcel: "", Takeaway: "", Delivery: "" };
const ORDER_SCREEN_BUTTON_CLASS = "h-11 min-h-11 w-full whitespace-nowrap rounded-[8px] border px-2 text-center text-[13px] leading-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

const formatCurrency = (amount) => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
}).format(amount);


const getEditDistance = (left, right) => {
    let previousRow = Array.from({ length: right.length + 1 }, (_, index) => index);
    let twoRowsBack = null;

    for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
        const currentRow = [leftIndex];
        for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
            const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
            let distance = Math.min(
                previousRow[rightIndex] + 1,
                currentRow[rightIndex - 1] + 1,
                previousRow[rightIndex - 1] + substitutionCost,
            );
            if (
                leftIndex > 1
                && rightIndex > 1
                && left[leftIndex - 1] === right[rightIndex - 2]
                && left[leftIndex - 2] === right[rightIndex - 1]
            ) {
                distance = Math.min(distance, twoRowsBack[rightIndex - 2] + 1);
            }
            currentRow[rightIndex] = distance;
        }
        twoRowsBack = previousRow;
        previousRow = currentRow;
    }

    return previousRow[right.length];
};

const isMenuItemMatch = (itemName, searchTerm) => {
    const normalizedName = itemName.toLowerCase();
    if (normalizedName.includes(searchTerm)) return true;

    const searchWords = searchTerm.split(/\s+/).filter(Boolean);
    const nameWords = normalizedName.split(/[^a-z0-9]+/).filter(Boolean);
    return searchWords.every((searchWord) => nameWords.some((nameWord) => {
        if (nameWord.includes(searchWord) || searchWord.includes(nameWord)) return true;
        const allowedDistance = searchWord.length > 7 ? 2 : 1;
        return Math.abs(nameWord.length - searchWord.length) <= allowedDistance
            && getEditDistance(searchWord, nameWord) <= allowedDistance;
    }));
};

const orderTypeFields = {
    Table: [
        { name: "tableNumber", label: "Table number", placeholder: "e.g. R1, L2, F1" },
    ],
    Parcel: [
        { name: "customerName", label: "Name", placeholder: "Enter customer name" },
        { name: "phone", label: "Phone number", placeholder: "Enter phone number" },
    ],
    Takeaway: [
        { name: "customerName", label: "Name", placeholder: "Enter customer name" },
        { name: "phone", label: "Phone number", placeholder: "Enter phone number" },
    ],
    Delivery: [
        { name: "customerName", label: "Name", placeholder: "Enter customer name" },
        { name: "phone", label: "Phone number", placeholder: "Enter phone number" },
        { name: "address", label: "Address", placeholder: "Enter delivery address", multiline: true },
    ],
};

const getOrderDetailsForType = (type, details = {}) => Object.fromEntries(
    (type === "Table" ? [
        ...orderTypeFields.Table,
        { name: "customerName" },
        { name: "phone" },
        { name: "address" },
    ] : (orderTypeFields[type] || []))
        .map(({ name }) => [name, name === "phone" ? normalizeCustomerPhone(details[name]) : details[name]])
        .filter(([, value]) => value !== undefined && value !== null && value !== ""),
);
const normalizeBillingOrderType = (type) => type === "Takeaway" ? "Parcel" : type;

const getCartProductId = (item) => {
    if (item.productId !== undefined && item.productId !== null) return String(item.productId);
    const itemId = String(item.id ?? "");
    return itemId.includes(":") ? itemId.slice(0, itemId.indexOf(":")) : itemId;
};

const getCartProductValue = (item) => {
    if (item.productId !== undefined && item.productId !== null) return item.productId;
    if (typeof item.id === "number") return item.id;
    const itemId = String(item.id ?? "");
    return itemId.includes(":") ? itemId.slice(0, itemId.indexOf(":")) : item.id;
};

const getCartVariationName = (item) => {
    if (item.variationName) return String(item.variationName);
    const itemId = String(item.id ?? "");
    const separator = itemId.indexOf(":");
    if (separator < 0) return "";
    const legacyVariation = itemId.slice(separator + 1);
    return legacyVariation === "base" ? "" : legacyVariation;
};

const NewOrder = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [cart, setCart] = useState([]);
    const [catalog, setCatalog] = useState(readCatalog);
    const [orderHistory, setOrderHistory] = useState(readOrders);
    const [selectedCategory, setSelectedCategory] = useState("Favourites");
    const [orderType, setOrderType] = useState("");
    const [orderTypeError, setOrderTypeError] = useState("");
    const [deliveryPrintDestination, setDeliveryPrintDestination] = useState("cashier");
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [summaryOpen, setSummaryOpen] = useState(false);
    const [orderDetails, setOrderDetails] = useState({});
    const [shortcutCode, setShortcutCode] = useState("");
    const [shortcutError, setShortcutError] = useState("");
    const [kotSearch, setKotSearch] = useState("");
    const [orderLookupError, setOrderLookupError] = useState("");
    const [paymentStatus, setPaymentStatus] = useState("due");
    const [existingKotNumber, setExistingKotNumber] = useState(null);
    const [kotPrintHistory, setKotPrintHistory] = useState([]);
    const [charges, setCharges] = useState(orderCharges);
    const [prepaidCash, setPrepaidCash] = useState("");
    const [prepaidOnline, setPrepaidOnline] = useState("");
    const [paymentError, setPaymentError] = useState("");
    const [actionMessage, setActionMessage] = useState("");
    const [printError, setPrintError] = useState("");
    const [retryAction, setRetryAction] = useState(null);
    const [actionInProgress, setActionInProgress] = useState(false);
    const [menuSearch, setMenuSearch] = useState("");
    const [heldOrders, setHeldOrdersState] = useState(readCachedHeldOrders);
    const [activeHeldOrderId, setActiveHeldOrderId] = useState(null);
    const [holdDrawerOpen, setHoldDrawerOpen] = useState(false);
    const [holdDrawerOrigin, setHoldDrawerOrigin] = useState(null);
    const [orderNote, setOrderNote] = useState("");
    const [pasteOrders, setPasteOrders] = useState([]);
    const [pasteOrderIndex, setPasteOrderIndex] = useState(0);
    const [pastePreviewOpen, setPastePreviewOpen] = useState(false);
    const [pasteWaitingForBill, setPasteWaitingForBill] = useState(false);
    const [pasteReading, setPasteReading] = useState(false);
    const [noteModal, setNoteModal] = useState(null);
    const [noteModalClosing, setNoteModalClosing] = useState(false);
    const [noteOrigin, setNoteOrigin] = useState(null);
    const [noteDraft, setNoteDraft] = useState("");
    const [variationItem, setVariationItem] = useState(null);
    const [variationClosing, setVariationClosing] = useState(false);
    const [variationOrigin, setVariationOrigin] = useState(null);
    const [tableCollision, setTableCollision] = useState(null);
    const [isEditingExistingOrder, setIsEditingExistingOrder] = useState(false);
    const [customerLookupMessage, setCustomerLookupMessage] = useState("");
    const existingOrderRef = useRef(null);
    const heldOrdersRef = useRef(heldOrders);
    const originalCartRef = useRef([]);
    const autoFilledCustomerRef = useRef(null);
    const orderListRef = useRef(null);
    const holdPanelRef = useRef(null);
    const notePanelRef = useRef(null);
    const variationPanelRef = useRef(null);
    const menuSearchRef = useRef(null);
    const kotSearchRef = useRef(null);
    const itemCodeRef = useRef(null);

    useLayoutEffect(() => {
        const panel = notePanelRef.current;
        if (!panel || !noteOrigin) return;
        const rect = panel.getBoundingClientRect();
        const x = Math.min(rect.width, Math.max(0, noteOrigin.x - rect.left));
        const y = Math.min(rect.height, Math.max(0, noteOrigin.y - rect.top));
        panel.style.setProperty("--interaction-origin", `${x}px ${y}px`);
    }, [noteModal, noteOrigin]);

    useLayoutEffect(() => {
        const panel = variationPanelRef.current;
        if (!panel || !variationOrigin) return;
        const rect = panel.getBoundingClientRect();
        const x = Math.min(rect.width, Math.max(0, variationOrigin.x - rect.left));
        const y = Math.min(rect.height, Math.max(0, variationOrigin.y - rect.top));
        panel.style.setProperty("--interaction-origin", `${x}px ${y}px`);
    }, [variationItem, variationOrigin]);

    useEffect(() => {
        const focusOrderField = (event) => {
            if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const target = event.target;
            if (target instanceof HTMLElement && (
                target.isContentEditable
                || target.closest("input, textarea, select, [role='dialog']")
            )) return;
            const fields = { i: itemCodeRef, s: menuSearchRef, k: kotSearchRef };
            const field = fields[event.key.toLowerCase()];
            if (!field) return;
            event.preventDefault();
            field.current?.focus();
        };
        window.addEventListener("keydown", focusOrderField);
        return () => window.removeEventListener("keydown", focusOrderField);
    }, []);

    const updateHeldOrders = useCallback((update) => {
        const nextOrders = typeof update === "function" ? update(heldOrdersRef.current) : update;
        heldOrdersRef.current = nextOrders;
        setHeldOrdersState(nextOrders);
        replaceCachedHeldOrders(nextOrders);
        void (async () => {
            const settings = await getSyncSettings();
            if (settings?.mode === "client") {
                if (!settings.enabled || !settings.host) throw new Error("The client is not connected to a host. This held order was not saved.");
                await pushHeldOrdersToHost(nextOrders);
                return;
            }
            await saveHeldOrdersToDb(nextOrders);
        })().catch((error) => {
            console.error("Could not save held orders:", error);
            setActionMessage(`Held order not saved: ${error instanceof Error ? error.message : String(error)}`);
        });
    }, []);
    const menuItems = catalog.menuItems;
    const pasteMenuOptions = useMemo(() => getOrderMenuOptions(menuItems), [menuItems]);
    const categories = useMemo(() => [
        "Favourites",
        "Frequently Used",
        ...catalog.categories.filter((category) => !["favourites", "favorites", "frequently used"].includes(String(category).toLowerCase())),
    ], [catalog.categories]);
    const frequentlyUsedItems = useMemo(
        () => getFrequentlyUsedItems(menuItems, orderHistory),
        [menuItems, orderHistory],
    );
    const itemByCode = useMemo(
        () => new Map(menuItems.filter((item) => String(item.code || "").trim()).map((item) => [String(item.code).trim(), item])),
        [menuItems],
    );

    useEffect(() => {
        readCatalogAsync().then(setCatalog);
    }, []);

    useEffect(() => {
        const refreshOrderHistory = () => setOrderHistory(readOrders());
        window.addEventListener("tyep-orders-updated", refreshOrderHistory);
        return () => window.removeEventListener("tyep-orders-updated", refreshOrderHistory);
    }, []);

    useEffect(() => {
        const phone = normalizeCustomerPhone(orderDetails.phone);
        if (phone.length !== 10 || !["Parcel", "Takeaway", "Delivery"].includes(orderType)) {
            setCustomerLookupMessage("");
            return undefined;
        }

        let isCurrentLookup = true;
        setCustomerLookupMessage("Looking up saved customer...");
        getCustomerByPhone(phone).then((customer) => {
            if (!isCurrentLookup) return;
            if (!customer) {
                setCustomerLookupMessage("No saved customer found");
                return;
            }

            setOrderDetails((currentDetails) => {
                if (normalizeCustomerPhone(currentDetails.phone) !== phone) return currentDetails;
                const nextDetails = { ...currentDetails };
                const filledValues = {};
                for (const field of ["customerName", "address"]) {
                    const value = String(customer[field] || "").trim();
                    if (value && !String(currentDetails[field] || "").trim()) {
                        nextDetails[field] = value;
                        filledValues[field] = value;
                    }
                }
                if (Object.keys(filledValues).length) {
                    autoFilledCustomerRef.current = { phone, values: filledValues };
                }
                return nextDetails;
            });
            setCustomerLookupMessage("Saved customer details found");
        }).catch((error) => {
            if (!isCurrentLookup) return;
            console.error("Could not look up saved customer details", error);
            setCustomerLookupMessage("Could not look up saved customer details");
        });

        return () => {
            isCurrentLookup = false;
        };
    }, [orderDetails.phone, orderType]);

    useEffect(() => {
        const refreshHeldOrders = () => {
            const latestHeldOrders = readCachedHeldOrders();
            heldOrdersRef.current = latestHeldOrders;
            setHeldOrdersState(latestHeldOrders);
        };
        const showHeldOrderSyncError = (event) => setActionMessage(event.detail?.message || "The host did not confirm the held order.");
        window.addEventListener("tyep-held-orders-updated", refreshHeldOrders);
        window.addEventListener("tyep-held-orders-sync-error", showHeldOrderSyncError);
        return () => {
            window.removeEventListener("tyep-held-orders-updated", refreshHeldOrders);
            window.removeEventListener("tyep-held-orders-sync-error", showHeldOrderSyncError);
        };
    }, []);

    useEffect(() => {
        if (cart.length > 0) {
            orderListRef.current?.scrollTo({ top: orderListRef.current.scrollHeight, behavior: "smooth" });
        }
    }, [cart.length]);

    useEffect(() => {
        const refreshCatalog = () => readCatalogAsync().then(setCatalog);
        window.addEventListener("tyep-catalog-updated", refreshCatalog);
        return () => window.removeEventListener("tyep-catalog-updated", refreshCatalog);
    }, []);

    const addToCart = useCallback((menuItem, variation = null) => {
        const selectedVariationName = String(variation?.name || menuItem.variationName || getCartVariationName(menuItem));
        const productId = getCartProductValue(menuItem);
        const cartId = `${productId}:${selectedVariationName || "base"}`;
        const cartItem = {
            ...menuItem,
            ...(variation ? {
                name: `${menuItem.name} - ${variation.name}`,
                price: variation.price,
            } : {}),
            ...(selectedVariationName ? { variationName: selectedVariationName } : {}),
            productId,
            id: cartId,
            quantity: 1,
            note: "",
        };
        setCart((currentCart) => {
            const existingItem = currentCart.find((item) => (
                getCartProductId(item) === String(productId)
                && getCartVariationName(item) === selectedVariationName
                && Number(item.price) === Number(cartItem.price)
                && !String(item.note || "").trim()
                && !item.pasteImported
            ));
            if (existingItem) {
                return currentCart.map((item) => item.id === existingItem.id
                    ? { ...item, quantity: item.quantity + 1 }
                    : item);
            }
            const matchingLineCount = currentCart.filter((item) => (
                String(item.id) === cartId || String(item.id).startsWith(`${cartId}:line:`)
            )).length;
            const uniqueId = matchingLineCount > 0
                ? `${cartId}:line:${matchingLineCount + 1}`
                : cartId;
            return [...currentCart, { ...cartItem, id: uniqueId }];
        });
    }, []);

    const selectMenuItem = useCallback((menuItem, event) => {
        if (menuItem.variations?.length) {
            setVariationOrigin(getInteractionOrigin(event?.currentTarget));
            setVariationClosing(false);
            setVariationItem(menuItem);
        } else {
            measureNextPaint("cart-tap-to-paint");
            addToCart(menuItem);
        }
    }, [addToCart]);

    useEffect(() => {
        const existingOrder = location.state?.existingOrder;
        if (existingOrder && existingOrderRef.current?.id !== existingOrder.id) {
            setTableCollision(null);
            existingOrderRef.current = existingOrder;
            setIsEditingExistingOrder(true);
            originalCartRef.current = existingOrder.cart.map((item) => ({ ...item }));
            setCart(existingOrder.cart);
            const existingOrderType = normalizeBillingOrderType(existingOrder.orderType === "Unassigned" ? "" : existingOrder.orderType);
            setOrderType(existingOrderType);
            setOrderDetails(getOrderDetailsForType(existingOrderType, existingOrder.orderDetails || {}));
            const existingCharges = existingOrder.charges || orderCharges;
            setCharges(existingOrder.orderType === "Takeaway"
                ? { ...existingCharges, Parcel: existingCharges.Takeaway ?? existingCharges.Parcel ?? "" }
                : existingCharges);
            setPrepaidCash(existingOrder.deliveryPayment?.prepaidCashPaise
                ? (existingOrder.deliveryPayment.prepaidCashPaise / 100).toFixed(2)
                : "");
            setPrepaidOnline(existingOrder.deliveryPayment?.prepaidOnlinePaise
                ? (existingOrder.deliveryPayment.prepaidOnlinePaise / 100).toFixed(2)
                : "");
            setOrderNote(existingOrder.orderNote || "");
            setPaymentStatus(existingOrder.paymentStatus === "paid" ? "paid" : "due");
            setExistingKotNumber(existingOrder.tokenNumber || existingOrder.orderNumber || existingOrder.id);
            setKotPrintHistory(existingOrder.kotPrintHistory || []);
        }

        const selectedMenuItem = location.state?.selectedMenuItem;
        if (selectedMenuItem) {
            const selectedCategoryName = selectedMenuItem.category || "All";
            setSelectedCategory(selectedCategoryName);
            if (selectedMenuItem.variations?.length) {
                setVariationItem(selectedMenuItem);
            } else {
                addToCart(selectedMenuItem);
            }
        }

        const tableNumber = location.state?.tableNumber;
        if (!tableNumber) return;
        setTableCollision(null);
        setKotPrintHistory([]);
        setOrderType("Table");
        setOrderDetails({ tableNumber });
        window.history.replaceState({}, document.title);
    }, [addToCart, location.state]);

    const updateQuantity = (itemId, change) => {
        setCart((currentCart) => currentCart
            .map((item) => {
                if (item.id !== itemId) return item;
                const quantity = item.quantity + change;
                return {
                    ...item,
                    quantity,
                    ...(item.lineTotal !== undefined ? { lineTotal: (toPaise(item.price) * quantity) / 100 } : {}),
                };
            })
            .filter((item) => item.quantity > 0));
    };

    const removeOneItem = (item) => {
        if (item.quantity > 1) {
            updateQuantity(item.id, -1);
            return;
        }
        const itemIndex = cart.findIndex((currentItem) => currentItem.id === item.id);
        updateQuantity(item.id, -1);
        showUndoToast(`Removed ${item.name}`, () => {
            setCart((currentCart) => {
                const existing = currentCart.find((currentItem) => currentItem.id === item.id);
                if (existing) {
                    return currentCart.map((currentItem) => currentItem.id === item.id
                        ? { ...currentItem, quantity: currentItem.quantity + item.quantity }
                        : currentItem);
                }
                const restoredCart = [...currentCart];
                restoredCart.splice(Math.min(itemIndex, restoredCart.length), 0, item);
                return restoredCart;
            });
        });
    };

    const setItemQuantity = (itemId, value) => {
        const quantity = Number.parseInt(value, 10);
        setCart((currentCart) => currentCart
            .map((item) => {
                if (item.id !== itemId) return item;
                const nextQuantity = Number.isNaN(quantity) ? 0 : Math.max(0, quantity);
                return {
                    ...item,
                    quantity: nextQuantity,
                    ...(item.lineTotal !== undefined ? { lineTotal: (toPaise(item.price) * nextQuantity) / 100 } : {}),
                };
            })
            .filter((item) => item.quantity > 0));
    };

    const charge = Number.parseFloat(charges[orderType]) || 0;
    const bill = useMemo(() => calculateBill({
        cart,
        deliveryCharge: orderType === "Delivery" ? charge : 0,
        parcelCharge: orderType === "Parcel" || orderType === "Takeaway" ? charge : 0,
    }), [cart, charge, orderType]);
    const subtotal = bill.subtotal;
    const selectedQuantityByProduct = useMemo(() => cart.reduce((quantities, item) => {
        const productId = getCartProductId(item);
        if (productId) quantities.set(productId, (quantities.get(productId) || 0) + Number(item.quantity || 0));
        return quantities;
    }, new Map()), [cart]);
    const total = bill.total;
    const visibleItems = useMemo(() => selectedCategory === "Favourites"
        ? menuItems.filter((item) => item.favorite)
        : selectedCategory === "Frequently Used"
            ? frequentlyUsedItems
            : selectedCategory === "All"
                ? menuItems
                : menuItems.filter((item) => item.category === selectedCategory),
    [frequentlyUsedItems, menuItems, selectedCategory]);
    const currentOrderFields = orderType ? orderTypeFields[orderType] : [];
    const searchTerm = useDeferredValue(menuSearch.toLowerCase().trim());
    const filteredItems = useMemo(() => searchTerm
        ? visibleItems.filter((item) => isMenuItemMatch(item.name, searchTerm))
        : visibleItems, [searchTerm, visibleItems]);
    const canPrint = Boolean(orderType);
    const handleDetailChange = (event) => {
        const { name, value } = event.target;
        setOrderDetails((currentDetails) => ({ ...currentDetails, [name]: value }));
    };

    const handleTableNumberChange = (event) => {
        const tableNumber = event.target.value;
        setOrderDetails((currentDetails) => ({ ...currentDetails, tableNumber }));
        setTableCollision(null);
        if (!tableNumber.trim() || existingOrderRef.current?.orderDetails?.tableNumber === tableNumber.trim()) return;
        const runningOrder = readOrders().find((order) => order.orderType === "Table" && order.status !== "completed" && order.orderDetails?.tableNumber === tableNumber.trim());
        if (runningOrder) setTableCollision(runningOrder);
    };

    const handlePhoneChange = (event) => {
        const phone = event.target.value.replace(/\D/g, "").slice(0, 10);
        const autoFilledCustomer = autoFilledCustomerRef.current;
        setOrderDetails((currentDetails) => {
            const nextDetails = { ...currentDetails, phone };
            if (autoFilledCustomer && normalizeCustomerPhone(phone) !== autoFilledCustomer.phone) {
                for (const [field, value] of Object.entries(autoFilledCustomer.values)) {
                    if (currentDetails[field] === value) nextDetails[field] = "";
                }
            }
            return nextDetails;
        });
        if (autoFilledCustomer && normalizeCustomerPhone(phone) !== autoFilledCustomer.phone) {
            autoFilledCustomerRef.current = null;
        }
    };

    const handleOrderDetailsKeyDown = (event) => {
        if (event.key !== "Enter" || event.target instanceof HTMLTextAreaElement) return;
        event.preventDefault();
        setDetailsOpen(false);
    };

    const handleShortcutSubmit = (event) => {
        if (event.key !== "Enter") return;

        const item = itemByCode.get(shortcutCode.trim());
        if (!item) {
            setShortcutError("Code not found");
            return;
        }

        selectMenuItem(item);
        setShortcutCode("");
        setShortcutError("");
    };

    const handleOrderLookup = (event) => {
        if (event.key !== "Enter") return;

        const searchValue = kotSearch.trim();
        if (!searchValue) return;

        const order = orderHistory.find((candidate) => (
            [candidate.tokenNumber, candidate.orderNumber]
                .some((number) => String(number || "").toLowerCase() === searchValue.toLowerCase())
        ));

        if (!order) {
            setOrderLookupError("KOT not found");
            return;
        }

        setOrderLookupError("");
        setKotSearch("");
        navigate("/new-order", {
            state: { from: location.state?.from || "/", existingOrder: order },
        });
    };

    const handleChargeChange = (event) => {
        const value = event.target.value;
        setCharges((currentCharges) => ({
            ...currentCharges,
            [orderType]: value,
        }));
    };

    const changeOrderType = (type) => {
        setOrderType(type);
        setOrderTypeError("");
        setPaymentError("");
        if (type !== "Delivery") {
            setPrepaidCash("");
            setPrepaidOnline("");
        }
        setOrderDetails(getOrderDetailsForType(type, orderDetails));
        setCharges(orderCharges);
        setDetailsOpen(Boolean(type));
        setSummaryOpen(false);
    };

    const holdCurrentOrder = () => {
        if (cart.length === 0 && !existingOrderRef.current) return;

        const heldOrder = {
            id: activeHeldOrderId || Date.now(),
            cart,
            orderType,
            orderDetails: getOrderDetailsForType(orderType, orderDetails),
            charges,
            prepaidCash,
            prepaidOnline,
            paymentStatus,
            total,
            orderNote,
            label: orderType || "Unassigned order",
        };
        updateHeldOrders((currentOrders) => activeHeldOrderId
            ? currentOrders.map((order) => order.id === activeHeldOrderId ? heldOrder : order)
            : [...currentOrders, heldOrder]);
        setCart([]);
        setOrderType("");
        setOrderDetails({});
        setOrderNote("");
        setCharges(orderCharges);
        setPrepaidCash("");
        setPrepaidOnline("");
        setPaymentError("");
        setPaymentStatus("due");
        setDetailsOpen(false);
        setActiveHeldOrderId(null);
        setIsEditingExistingOrder(false);
        existingOrderRef.current = null;
        originalCartRef.current = [];
        setExistingKotNumber(null);
        setKotPrintHistory([]);
    };

    const restoreHeldOrder = (heldOrder) => {
        setCart(heldOrder.cart);
        setOrderType(heldOrder.orderType);
        setOrderDetails(heldOrder.orderDetails);
        setOrderNote(heldOrder.orderNote || "");
        setCharges(heldOrder.orderType === "Takeaway"
            ? { ...heldOrder.charges, Parcel: heldOrder.charges.Takeaway ?? heldOrder.charges.Parcel ?? "" }
            : heldOrder.charges);
        setPrepaidCash(heldOrder.prepaidCash || "");
        setPrepaidOnline(heldOrder.prepaidOnline || "");
        setPaymentStatus(heldOrder.paymentStatus || "due");
        setDetailsOpen(false);
        setActiveHeldOrderId(heldOrder.id);
        setHoldDrawerOpen(false);
    };

    const closeNoteModal = () => setNoteModalClosing(true);

    const finishNoteModalClose = (event) => {
        if (event.target !== event.currentTarget || !noteModalClosing) return;
        setNoteModal(null);
        setNoteModalClosing(false);
    };

    const closeVariationModal = () => setVariationClosing(true);

    const finishVariationClose = (event) => {
        if (event.target !== event.currentTarget || !variationClosing) return;
        setVariationItem(null);
        setVariationClosing(false);
    };

    const saveNote = () => {
        if (noteModal?.type === "order") {
            setOrderNote(noteDraft);
        } else if (noteModal?.type === "item") {
            setCart((currentCart) => currentCart.map((item) => item.id === noteModal.itemId
                ? { ...item, note: noteDraft }
                : item));
        }
        closeNoteModal();
    };

    const openOrderNote = (event) => {
        setNoteOrigin(getInteractionOrigin(event.currentTarget));
        setNoteModalClosing(false);
        setNoteDraft(orderNote);
        setNoteModal({ type: "order" });
    };

    const cancelPasteOrders = () => {
        setPasteOrders([]);
        setPasteOrderIndex(0);
        setPastePreviewOpen(false);
        setPasteWaitingForBill(false);
    };

    const handlePasteOrder = async () => {
        if (cart.length > 0 || isEditingExistingOrder || pasteReading) return;
        setPasteReading(true);
        setActionMessage("");
        try {
            const clipboardText = window.tyepDesktop?.readClipboardText
                ? await window.tyepDesktop.readClipboardText()
                : await navigator.clipboard?.readText();
            if (typeof clipboardText !== "string" || !clipboardText.trim()) {
                setActionMessage("Clipboard is empty. Copy a WhatsApp order first.");
                return;
            }

            const parsedOrders = parsePasteOrders(clipboardText).map((order) => ({
                ...order,
                items: order.items.map((item) => {
                    const matchResult = matchOrderItemToMenu(item.name, pasteMenuOptions);
                    const nextItem = { ...item, ...matchResult };
                    nextItem.priceChoice = getSuggestedPriceChoice(nextItem);
                    return nextItem;
                }),
            }));
            if (parsedOrders.length === 0) {
                setActionMessage("No order items were found. Check that the copied message includes item names and prices.");
                return;
            }
            setPasteOrders(parsedOrders);
            setPasteOrderIndex(0);
            setPasteWaitingForBill(false);
            setPastePreviewOpen(true);
        } catch (error) {
            console.error("Could not read the copied WhatsApp order:", error);
            setActionMessage(`Could not read the clipboard. Copy the order and try again. ${error?.message || ""}`.trim());
        } finally {
            setPasteReading(false);
        }
    };

    const continuePasteOrders = () => {
        if (!pasteWaitingForBill || pasteOrderIndex + 1 >= pasteOrders.length) return;
        setPasteOrderIndex((index) => index + 1);
        setPasteWaitingForBill(false);
        setPastePreviewOpen(true);
        setActionMessage("");
    };

    const addPastedOrderToBill = (order) => {
        if (cart.length > 0 || isEditingExistingOrder) {
            setActionMessage("Finish the current bill before adding a pasted order.");
            return;
        }
        const importId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const importedItems = order.items.map((item, index) => {
            const product = item.match?.menuItem;
            const productId = item.match?.productId ?? `custom-${importId}-${index}`;
            const unitPrice = getPasteLineUnitPrice(item);
            return {
                ...(product || {}),
                id: `paste-${importId}-${index}`,
                productId,
                name: item.match?.name || item.name,
                ...(item.match?.variationName ? { variationName: item.match.variationName } : {}),
                price: unitPrice,
                lineTotal: getPasteLineTotal(item),
                quantity: item.quantity,
                note: item.note || "",
                pasteImported: true,
                ...(product ? {} : { customItem: true }),
            };
        });
        setCart(importedItems);
        const orderTypeForBill = normalizeBillingOrderType(order.orderType);
        setOrderType(orderTypeForBill);
        setOrderTypeError("");
        setOrderDetails({
            ...order.orderDetails,
            phone: normalizeCustomerPhone(order.orderDetails.phone),
        });
        setOrderNote("");
        setCharges(orderCharges);
        setPaymentStatus("due");
        setDetailsOpen(Boolean(orderTypeForBill));
        setSummaryOpen(false);
        setPastePreviewOpen(false);

        if (pasteOrderIndex + 1 < pasteOrders.length) {
            setPasteWaitingForBill(true);
            setActionMessage(`Order ${pasteOrderIndex + 1} added. Finish this bill to review Order ${pasteOrderIndex + 2} of ${pasteOrders.length}.`);
        } else {
            cancelPasteOrders();
            setActionMessage("");
        }
    };
    
    const clearOrder = () => {
        setCart([]);
    };

    const resetOrder = () => {
        setCart([]);
        setOrderType("");
        setOrderDetails({});
        setOrderNote("");
        setPaymentStatus("due");
        setCharges(orderCharges);
        setPrepaidCash("");
        setPrepaidOnline("");
        setPaymentError("");
        setDetailsOpen(false);
        setSummaryOpen(false);
        setActiveHeldOrderId(null);
        existingOrderRef.current = null;
        originalCartRef.current = [];
        setIsEditingExistingOrder(false);
        setExistingKotNumber(null);
        setKotPrintHistory([]);
        if (pasteWaitingForBill && pasteOrderIndex + 1 < pasteOrders.length) {
            setPasteOrderIndex((index) => index + 1);
            setPasteWaitingForBill(false);
            setPastePreviewOpen(true);
            setActionMessage("");
        }
    };

    const holdCollisionOrder = () => {
        if (cart.length === 0) return;

        const heldOrder = {
            id: Date.now(),
            cart,
            orderType: "Table",
            orderDetails: getOrderDetailsForType(orderType, orderDetails),
            charges,
            total,
            orderNote,
            label: `Table ${orderDetails.tableNumber}`,
        };
        const nextHeldOrders = [...heldOrders, heldOrder];
        updateHeldOrders(nextHeldOrders);
        navigate("/Tables", { state: { from: "/new-order", settleOrderId: tableCollision.id } });
    };

    const changedItems = () => {
        const originalItems = new Map(originalCartRef.current.map((item) => [item.id, item]));
        return cart.flatMap((item) => {
            const originalItem = originalItems.get(item.id);
            if (!originalItem) return [item];
            const quantityAdded = item.quantity - originalItem.quantity;
            const itemChanged = item.name !== originalItem.name || item.price !== originalItem.price || item.note !== originalItem.note;
            if (quantityAdded > 0) return [{ ...item, quantity: quantityAdded }];
            if (quantityAdded === 0 && itemChanged) return [item];
            return [];
        });
    };

    const removedItems = () => {
        const currentItems = new Map(cart.map((item) => [item.id, item]));
        return originalCartRef.current.flatMap((item) => {
            const currentItem = currentItems.get(item.id);
            const removedQuantity = Number(item.quantity || 0) - Number(currentItem?.quantity || 0);
            return removedQuantity > 0 ? [{ ...item, quantity: removedQuantity }] : [];
        });
    };

    const completeOrder = async (status, destination = null, templateDestination = destination) => {
        if (actionInProgress) return;
        if (cart.length === 0 && !existingOrderRef.current) return;
        if (!orderType) {
            setOrderTypeError("Choose Table, Parcel / Takeaway, or Delivery before saving or sending a KOT.");
            return;
        }
        const prepaidCashPaise = toPaise(prepaidCash);
        const prepaidOnlinePaise = toPaise(prepaidOnline);
        if (orderType === "Delivery" && (prepaidCashPaise < 0 || prepaidOnlinePaise < 0
            || prepaidCashPaise + prepaidOnlinePaise > toPaise(total))) {
            setPaymentError("Payment received before delivery cannot be more than the order total.");
            setSummaryOpen(true);
            return;
        }
        setPaymentError("");

        const order = {
            ...(existingOrderRef.current || {}),
            schemaVersion: ORDER_SCHEMA_VERSION,
            id: existingOrderRef.current?.id || Date.now(),
            orderNumber: existingOrderRef.current?.orderNumber || getNextBillNumber(),
            tokenNumber: existingOrderRef.current?.tokenNumber || getNextTokenNumber(),
            cart,
            orderType,
            orderDetails,
            ...(getCustomerId(orderDetails.phone) ? { customerId: getCustomerId(orderDetails.phone) } : {}),
            ...(orderType === "Delivery" ? {
                deliveryDispatch: createDeliveryDispatch(existingOrderRef.current?.deliveryDispatch),
                deliveryPayment: {
                    prepaidCashPaise,
                    prepaidOnlinePaise,
                },
            } : {}),
            temporaryTable: orderType === "Table" && Boolean(orderDetails.tableNumber) && !readTablesAsync
                ? false
                : !readTables().includes(orderDetails.tableNumber),
            charges,
            subtotal,
            total,
            orderNote,
            paymentStatus,
            status,
            billSavedAt: undefined,
            billSplit: undefined,
            destination,
            createdAt: existingOrderRef.current?.createdAt || new Date().toISOString(),
        };

        let completionMessage = status === "saved" ? "Bill saved" : "KOT saved";
        setActionMessage("");
        setPrintError("");
        setRetryAction(null);
        setActionInProgress(true);
        let retryPrinter = null;
        let orderSaved = false;
        const previousOrders = readOrders();

        try {
            if (existingOrderRef.current) {
                updateOrder(order.id, order);
            } else {
                appendOrder(order);
            }
            await flushOrderWrites();
            orderSaved = true;

            if (!destination) {
                if (activeHeldOrderId) {
                    updateHeldOrders((currentOrders) => currentOrders.filter((heldOrder) => heldOrder.id !== activeHeldOrderId));
                }
                notifyUser(completionMessage, { kind: "completion" });
                resetOrder();
                return;
            }

            const printOptions = templateDestination && templateDestination !== destination
                ? { templateDestination }
                : undefined;
            let printed = false;

            if (status === "saved") {
                completionMessage = "Bill saved and printed";
                retryPrinter = () => printOrder(order, destination, printOptions);
                printed = await retryPrinter();
                if (!printed) throw new Error("The printer did not accept the bill.");
            } else if (!existingOrderRef.current) {
                completionMessage = `KOT sent (${order.cart.length} new items)`;
                retryPrinter = () => printOrder(order, destination, printOptions);
                printed = await retryPrinter();
                if (!printed) throw new Error("The kitchen printer did not accept the KOT.");
                if (orderType === "Table") recordKotPrint(order, order.cart);
            } else {
                const itemsToPrint = changedItems();
                const itemsRemoved = removedItems();

                if (itemsToPrint.length > 0 && itemsRemoved.length > 0) {
                    completionMessage = "Kitchen ticket updated";
                } else if (itemsToPrint.length > 0) {
                    completionMessage = `KOT sent (${itemsToPrint.length} new items)`;
                } else if (itemsRemoved.length > 0) {
                    completionMessage = "Cancelled items sent to kitchen";
                } else {
                    notifyUser("No new items to send to the kitchen.", { kind: "warning" });
                    resetOrder();
                    return;
                }

                if (itemsRemoved.length > 0) {
                    const removalSlip = { ...order, cart: itemsRemoved, kotAction: "cancel-items" };
                    retryPrinter = () => printOrder(removalSlip, "kitchen");
                    printed = await retryPrinter();
                    if (!printed) throw new Error("The cancelled-items ticket could not be printed.");
                }

                if (itemsToPrint.length > 0) {
                    retryPrinter = () => printOrder({ ...order, cart: itemsToPrint }, "kitchen", printOptions);
                    printed = await retryPrinter();
                    if (!printed) throw new Error("The new kitchen items could not be printed.");
                    if (orderType === "Table") recordKotPrint(order, itemsToPrint);
                }
            }

            if (activeHeldOrderId) {
                updateHeldOrders((currentOrders) => currentOrders.filter((heldOrder) => heldOrder.id !== activeHeldOrderId));
            }
            notifyUser(completionMessage, { kind: "completion" });
            resetOrder();
        } catch (error) {
            const message = error?.message || "Printing failed.";
            if (!orderSaved) {
                replaceCachedOrders(previousOrders);
                setPrintError(`Order was not saved. Printing was not attempted. ${message}`);
                setRetryAction(null);
            } else {
                setPrintError(`${message} The order is saved.`);
                setRetryAction(() => async () => {
                    if (!retryPrinter) return;
                    setActionInProgress(true);
                    setPrintError("");
                    try {
                        const printed = await retryPrinter();
                        if (!printed) {
                            setPrintError("Printing failed again. The order is saved.");
                            return;
                        }
                        if (status !== "saved") {
                            if (!existingOrderRef.current) {
                                if (orderType === "Table") recordKotPrint(order, order.cart);
                            } else if (destination === "kitchen") {
                                const itemsToPrint = changedItems();
                                if (itemsToPrint.length > 0 && orderType === "Table") recordKotPrint(order, itemsToPrint);
                            }
                        }
                        notifyUser(completionMessage, { kind: "completion" });
                        resetOrder();
                    } catch (retryError) {
                        setPrintError(`${retryError?.message || "Printing failed."} The order is saved.`);
                    } finally {
                        setActionInProgress(false);
                    }
                });
            }
        } finally {
            setActionInProgress(false);
        }
    };

    const openItemNote = (item, event) => {
        setNoteOrigin(getInteractionOrigin(event.currentTarget));
        setNoteModalClosing(false);
        setNoteDraft(item.note || "");
        setNoteModal({ type: "item", itemId: item.id });
    };

    const noteItem = noteModal?.type === "item"
        ? cart.find((item) => item.id === noteModal.itemId)
        : null;

    const discardHeldOrder = (heldOrderId) => {
        const heldOrderIndex = heldOrdersRef.current.findIndex((order) => order.id === heldOrderId);
        const discardedOrder = heldOrdersRef.current[heldOrderIndex];
        if (!discardedOrder) return;
        const wasActive = activeHeldOrderId === heldOrderId;
        updateHeldOrders((currentOrders) => currentOrders.filter((order) => order.id !== heldOrderId));
        if (activeHeldOrderId === heldOrderId) setActiveHeldOrderId(null);
        showUndoToast("Held order discarded", () => {
            updateHeldOrders((currentOrders) => {
                if (currentOrders.some((order) => order.id === heldOrderId)) return currentOrders;
                const restoredOrders = [...currentOrders];
                restoredOrders.splice(Math.min(heldOrderIndex, restoredOrders.length), 0, discardedOrder);
                return restoredOrders;
            });
            if (wasActive) setActiveHeldOrderId(heldOrderId);
        });
    };

    const openHeldOrders = (event) => {
        const triggerPoint = getInteractionOrigin(event.currentTarget);
        const panelRect = holdPanelRef.current?.getBoundingClientRect();
        if (triggerPoint && panelRect) {
            const panelLeft = holdDrawerOpen ? panelRect.left : panelRect.left - panelRect.width;
            setHoldDrawerOrigin({
                x: triggerPoint.x - panelLeft,
                y: triggerPoint.y - panelRect.top,
            });
        }
        setHoldDrawerOpen(true);
    };

    const renderCategoryButton = (category) => (
        <button
            key={category}
            type="button"
            onClick={() => {
                measureNextPaint("category-switch");
                setSelectedCategory(category);
            }}
            className={`min-h-11 rounded-[14px] px-4 py-3 text-left text-sm font-medium transition-[transform,background-color,color] duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${selectedCategory === category
                ? "bg-accent text-ink"
                : "text-text-3 hover:bg-surface-2 hover:text-text-1"}`}
        >
            {category}
        </button>
    );

    const primaryAction = !canPrint ? "save" : orderType === "Table" ? "kot" : "bill";

    return (
        <main className="h-screen overflow-hidden bg-surface-0 px-4 py-3 text-text-1 sm:px-6">
            <div className="mx-auto flex h-full w-full flex-col">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <BackButton to={location.state?.from || "/"} label={`Back to ${location.state?.from === "/Tables" ? "tables" : "home"}`} />
                    <div className="flex-1">
                        <p className="text-[11px] uppercase tracking-[0.16em] text-text-3">Point of sale</p>
                        <h1 className="text-xl font-semibold sm:text-2xl">New Order</h1>
                    </div>
                    <Link
                        to="/Tables"
                        state={{ from: "/new-order" }}
                        className="flex items-center gap-2 rounded-[12px] border border-border bg-surface-1 px-4 py-3 text-sm font-medium text-text-2 transition-colors hover:bg-accent hover:text-ink"
                    >
                        <MdOutlineTableBar className="size-4" />
                        Tables
                    </Link>
                    <button
                        type="button"
                        onClick={openHeldOrders}
                        className="flex items-center gap-2 rounded-[12px] border border-border bg-surface-1 px-4 py-3 text-sm font-medium text-text-2 transition-colors hover:bg-accent hover:text-ink"
                    >
                        <FaClockRotateLeft className="size-4" />
                        Hold
                        {heldOrders.length > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-ink">{heldOrders.length}</span>}
                    </button>
                    <button
                        type="button"
                        onClick={() => pasteWaitingForBill ? continuePasteOrders() : void handlePasteOrder()}
                        disabled={pasteReading || (pasteWaitingForBill ? cart.length > 0 : cart.length > 0 || isEditingExistingOrder)}
                        title={pasteWaitingForBill
                            ? cart.length > 0 ? "Finish or clear this bill to review the next order" : "Review the next pasted order"
                            : cart.length > 0 ? "Finish or clear the current bill before pasting another order" : "Paste a copied WhatsApp order"}
                        className="flex min-h-11 items-center gap-2 rounded-[12px] border border-border-accent bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {pasteReading ? "Reading clipboard..." : pasteWaitingForBill ? `Review Order ${pasteOrderIndex + 1} of ${pasteOrders.length}` : "Paste Order"}
                    </button>
                </div>

                <div className="grid min-h-0 flex-1 gap-6 overflow-hidden lg:grid-cols-[6fr_4fr]">
                    <section className="pos-panel grid min-h-0 overflow-hidden p-4 lg:grid-cols-[2fr_5fr]">
                    <aside className="grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden">
                        <h2 className="mb-4 text-xl font-semibold">Categories</h2>
                        <div className="grid grid-cols-2 gap-2 pb-2 lg:grid-cols-1">
                            {categories.slice(0, 2).map(renderCategoryButton)}
                        </div>
                        <div className="grid min-h-0 grid-cols-2 content-start gap-2 overflow-y-auto lg:grid-cols-1">
                            {categories.slice(2).map(renderCategoryButton)}
                        </div>
                    </aside>

                    <section className="scrollbar-hide min-h-0 overflow-y-auto lg:pl-4">
                        <div className="mb-4">
                            <h2 className="text-xl font-semibold">Menu</h2>
                            <div className="mt-2 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
                                <input
                                    ref={menuSearchRef}
                                    type="search"
                                    value={menuSearch}
                                    onChange={(event) => {
                                        measureNextPaint("search-keystroke");
                                        setMenuSearch(event.target.value);
                                    }}
                                    placeholder="Search menu"
                                    aria-label="Search menu by name"
                                    className="min-w-0 rounded-[10px] border border-border bg-surface-0 px-2 py-2 text-sm text-text-1 outline-none placeholder:text-subtle focus:border-border-accent"
                                />
                                <input
                                    ref={kotSearchRef}
                                    type="search"
                                    value={kotSearch}
                                    onChange={(event) => {
                                        setKotSearch(event.target.value);
                                        setOrderLookupError("");
                                    }}
                                    onKeyDown={handleOrderLookup}
                                    placeholder="KOT"
                                    aria-label="Find order by KOT number"
                                    className="min-w-0 rounded-[10px] border border-border bg-surface-0 px-2 py-2 text-sm text-text-1 outline-none placeholder:text-subtle focus:border-border-accent"
                                />
                                <input
                                    ref={itemCodeRef}
                                    type="text"
                                    value={shortcutCode}
                                    onChange={(event) => {
                                        setShortcutCode(event.target.value);
                                        setShortcutError("");
                                    }}
                                    onKeyDown={handleShortcutSubmit}
                                    placeholder="Item code"
                                    inputMode="numeric"
                                    aria-label="Add item by item code"
                                    className="min-w-0 rounded-[10px] border border-border bg-surface-0 px-2 py-2 text-sm text-text-1 outline-none placeholder:text-subtle focus:border-border-accent"
                                />
                            </div>
                            {orderLookupError && <p className="mt-1 text-xs text-danger" role="alert">{orderLookupError}</p>}
                            {shortcutError && <p className="mt-1 text-xs text-danger" role="alert">{shortcutError}</p>}
                        </div>
                        <div
                            className="grid content-start gap-2"
                            style={{
                                gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))",
                            }}
                        >
                            {filteredItems.length === 0 && selectedCategory === "Frequently Used" && !searchTerm && (
                                <p className="col-span-full rounded-[12px] bg-surface-0 p-4 text-sm text-text-3">
                                    Frequently used items will appear here after completed orders.
                                </p>
                            )}
                            {filteredItems.map((menuItem) => {
                                const selectedQuantity = selectedQuantityByProduct.get(String(menuItem.id)) || 0;
                                return <MenuItemCard
                                    key={menuItem.id}
                                    menuItem={menuItem}
                                    selectedQuantity={selectedQuantity}
                                    onSelect={selectMenuItem}
                                    formatCurrency={formatCurrency}
                                />;
                            })}
                        </div>
                    </section>
                    </section>

                    <div className="flex min-h-0 flex-col gap-4 overflow-hidden">
                        <div className="flex h-7 shrink-0 items-center" aria-live="polite">
                            {orderType === "Table"
                                ? orderDetails.tableNumber
                                    ? <p className="w-full truncate text-sm font-semibold text-accent" title={`Table ${orderDetails.tableNumber} selected`}>Table {orderDetails.tableNumber} selected</p>
                                    : <p className="w-full text-sm font-medium text-warning">Select a table</p>
                                : orderType
                                    ? <p className="w-full truncate text-sm font-semibold text-accent" title={`${orderType} order`}>{orderType} order</p>
                                    : <p className="w-full text-sm text-text-3">Choose an order type</p>}
                        </div>
                        {(orderType === "Delivery" || orderType === "Parcel" || orderType === "Takeaway") && (
                            <button
                                type="button"
                                onClick={() => setDetailsOpen(true)}
                                className="flex h-[44px] shrink-0 flex-col justify-center rounded-[10px] border border-border px-3 text-left hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                                title={orderType === "Delivery" ? `${orderDetails.phone || "Add phone"} · ${orderDetails.address || "Add address"}` : orderDetails.customerName || "Add name"}
                            >
                                {orderType === "Delivery" ? (
                                    <>
                                        <span className={`truncate text-xs ${orderDetails.phone ? "text-text-1" : "text-danger"}`}>{orderDetails.phone || "Add phone"}</span>
                                        <span className={`truncate text-xs ${orderDetails.address ? "text-text-1" : "text-danger"}`} style={{ WebkitLineClamp: 2, display: "-webkit-box", WebkitBoxOrient: "vertical" }}>{orderDetails.address || "Add address"}</span>
                                    </>
                                ) : (
                                    <span className={`truncate text-xs ${orderDetails.customerName ? "text-text-1" : "text-danger"}`}>{orderDetails.customerName || "Add name"}</span>
                                )}
                            </button>
                        )}
                        {(orderTypeError || (cart.length > 0 && !orderType)) && (
                            <p className="rounded-[12px] border border-border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
                                {orderTypeError || "Select an order type to enable Save and KOT."}
                            </p>
                        )}

                        <aside ref={orderListRef} className="pos-panel relative flex min-h-0 flex-1 flex-col overflow-y-auto p-5" style={{ scrollbarWidth: "thin" }}>
                            <div className="flex shrink-0 items-center border-b border-border pb-3">
                                <div role="group" aria-label="Order type" className="flex shrink-0 gap-px overflow-hidden rounded-[6px] border border-border bg-border">
                                    {[
                                        { type: "Table", Icon: MdOutlineTableBar },
                                        { type: "Parcel", Icon: FaBagShopping },
                                        { type: "Delivery", Icon: MdDeliveryDining },
                                    ].map(({ type, Icon }) => (
                                        <div key={type} className="flex flex-col items-center bg-surface-0">
                                            <button
                                                type="button"
                                                aria-pressed={orderType === type}
                                                aria-label={`${type} order`}
                                                title={type}
                                                onClick={() => {
                                                    if (orderType === type) setDetailsOpen((isOpen) => !isOpen);
                                                    else changeOrderType(type);
                                                }}
                                                className={`flex size-11 min-h-11 min-w-11 shrink-0 aspect-square items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${orderType === type
                                                    ? "border-border-accent bg-accent text-ink"
                                                    : "bg-surface-0 text-text-2 hover:bg-surface-2 hover:text-text-1"}`}
                                            >
                                                <Icon className="size-5" aria-hidden="true" />
                                            </button>
                                            {type === "Table" && orderType === "Table" && orderDetails.tableNumber && (
                                                <span className="max-w-11 truncate px-1 pb-1 text-[10px] font-semibold text-accent" title={orderDetails.tableNumber}>{orderDetails.tableNumber}</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                                <div className="min-w-0 flex-1" aria-hidden="true" />
                                <button type="button" onClick={openOrderNote} className={`flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] border ${orderNote ? "border-border-accent bg-accent text-ink" : "border-border text-text-3 hover:bg-surface-2 hover:text-text-1"}`} aria-label="Add order note" title="Add order note">
                                    <FaRegStickyNote className="size-4" />
                                </button>
                                <div className="w-[20%] shrink-0" aria-hidden="true" />
                                <div role="group" aria-label="Payment and order controls" className="flex shrink-0 gap-[5px] overflow-hidden rounded-[6px] border border-border bg-border">
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={paymentStatus === "paid"}
                                        aria-label={`Payment status: ${paymentStatus === "paid" ? "Paid" : "Due"}`}
                                        title={`Payment status: ${paymentStatus === "paid" ? "Paid" : "Due"}`}
                                        onClick={() => setPaymentStatus((currentStatus) => currentStatus === "paid" ? "due" : "paid")}
                                        className={`flex size-11 min-h-11 min-w-11 items-center justify-center text-[10px] font-bold text-solid-foreground ${paymentStatus === "paid" ? "bg-success hover:bg-success" : "bg-danger hover:bg-danger"}`}
                                    >
                                        {paymentStatus === "paid" ? "Paid" : "Due"}
                                    </button>
                                    <button type="button" onClick={clearOrder} disabled={cart.length === 0} className="flex size-11 min-h-11 min-w-11 items-center justify-center text-text-3 hover:border-border-danger hover:bg-danger hover:text-solid-foreground disabled:cursor-not-allowed disabled:opacity-40" aria-label="Clear current order" title="Clear current order">
                                        <FaTrashCan className="size-4" />
                                    </button>
                                </div>
                            </div>

                            {orderType && detailsOpen && (
                                <section onKeyDown={handleOrderDetailsKeyDown} className="absolute left-4 right-4 top-[4.5rem] z-20 rounded-[12px] border border-border bg-surface-1 p-3 shadow-xl" aria-label={`${orderType} details`}>
                                    <div className="mb-2 flex items-center justify-between">
                                        <div>
                                            <h2 className="text-sm font-semibold">{orderType} details</h2>
                                            {isEditingExistingOrder && <p className="text-[10px] text-text-3">KOT {existingKotNumber || "-"}</p>}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setDetailsOpen(false)}
                                            aria-label={`Close ${orderType} details`}
                                            className="flex size-6 min-h-6 min-w-6 items-center justify-center rounded-[6px] text-text-3 hover:bg-surface-2 hover:text-text-1"
                                        >
                                            <FaChevronUp className="size-3" />
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        {currentOrderFields.map((field) => (
                                            <label key={field.name} className={`grid min-w-0 gap-1 text-xs font-medium text-text-3 ${field.multiline ? "col-span-2" : ""}`}>
                                                {field.label}
                                                {field.multiline ? (
                                                    <textarea
                                                        name={field.name}
                                                        value={orderDetails[field.name] || ""}
                                                        onChange={handleDetailChange}
                                                        placeholder={field.placeholder}
                                                        rows="2"
                                                        className="resize-none rounded-[8px] border border-border bg-surface-0 px-2 py-1.5 text-sm text-text-1 outline-none placeholder:text-subtle focus:border-border-accent"
                                                    />
                                                ) : (
                                                    <input
                                                        name={field.name}
                                                        type={field.name === "phone" ? "tel" : "text"}
                                                        inputMode={field.name === "phone" ? "numeric" : undefined}
                                                        maxLength={field.name === "phone" ? 10 : undefined}
                                                        value={orderDetails[field.name] || ""}
                                                        onChange={field.name === "phone"
                                                            ? handlePhoneChange
                                                            : field.name === "tableNumber"
                                                                ? handleTableNumberChange
                                                                : handleDetailChange}
                                                        placeholder={field.placeholder}
                                                        className="h-8 min-w-0 rounded-[8px] border border-border bg-surface-0 px-2 text-sm text-text-1 outline-none placeholder:text-subtle focus:border-border-accent"
                                                    />
                                                )}
                                                {field.name === "phone" && customerLookupMessage && (
                                                    <span className="text-[10px] font-normal text-text-3" aria-live="polite">{customerLookupMessage}</span>
                                                )}
                                            </label>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {pasteWaitingForBill && (
                                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 py-3" role="status">
                                    <span className="text-sm text-text-3">Order {pasteOrderIndex} added. Finish its bill before Order {pasteOrderIndex + 1} of {pasteOrders.length}.</span>
                                    <button type="button" onClick={cancelPasteOrders} className="min-h-11 rounded-[8px] px-2 text-sm text-danger-text underline">
                                        Cancel remaining
                                    </button>
                                </div>
                            )}

                            <div className="flex-[1_0_auto]">
                            <CurrentOrderItems
                                cart={cart}
                                isEditingExistingOrder={isEditingExistingOrder}
                                orderType={orderType}
                                kotPrintHistory={kotPrintHistory}
                                formatCurrency={formatCurrency}
                                onOpenItemNote={openItemNote}
                                onRemoveOne={removeOneItem}
                                onSetItemQuantity={setItemQuantity}
                                onAddItem={(item) => {
                                    if (item.pasteImported) {
                                        updateQuantity(item.id, 1);
                                        return;
                                    }
                                    addToCart(
                                        menuItems.find((menuItem) => menuItem.id === (item.productId || item.id)) || item,
                                        item.variationName ? { name: item.variationName, price: item.price } : null,
                                    );
                                }}
                            />
                            </div>

                            <div className="shrink-0 border-t border-border pt-2">
                                {(orderType === "Parcel" || orderType === "Takeaway" || orderType === "Delivery") && (
                                <>
                                <button
                                    type="button"
                                    onClick={() => setSummaryOpen((isOpen) => !isOpen)}
                                    aria-expanded={summaryOpen}
                                    aria-label={summaryOpen ? "Collapse price details" : "Expand price details"}
                                    title={summaryOpen ? "Collapse price details" : "Expand price details"}
                                    className="flex w-full items-center justify-between rounded-[10px] px-2 py-2 text-sm text-text-3 transition-colors hover:bg-surface-2 hover:text-text-1"
                                >
                                    <span className="flex items-center gap-3">
                                        Price details
                                        {summaryOpen ? <FaChevronUp className="size-3" /> : <FaChevronDown className="size-3" />}
                                    </span>
                                    <span>{formatCurrency(total)}</span>
                                </button>
                                <div className={`grid overflow-hidden transition-[max-height,opacity,margin] duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${summaryOpen ? "mt-2 max-h-64 opacity-100" : "mt-0 max-h-0 opacity-0"}`}>
                                    <div className="flex items-center justify-between px-2 text-sm text-text-3">
                                        <span>Items subtotal</span>
                                        <span>{formatCurrency(subtotal)}</span>
                                    </div>
                                    {(orderType === "Parcel" || orderType === "Takeaway" || orderType === "Delivery") && (
                                        <label className="mt-2 flex items-center justify-between gap-3 px-2 text-sm text-text-3">
                                            <span>{orderType === "Delivery" ? "Delivery charges" : "Parcel charges"}</span>
                                            <span className="flex items-center rounded-[10px] border border-border bg-surface-0 px-2 text-text-1">
                                                <span>₹</span>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    pattern="[0-9]*\.?[0-9]*"
                                                    value={charges[orderType]}
                                                    onChange={handleChargeChange}
                                                    placeholder="0.00"
                                                    aria-label={`${orderType === "Delivery" ? "Delivery" : "Parcel"} charges`}
                                                    className="w-20 bg-transparent px-1 py-1 text-right outline-none"
                                                />
                                            </span>
                                        </label>
                                    )}
                                    {orderType === "Delivery" && (
                                        <div className="mt-3 border-t border-border pt-3">
                                            <p className="px-2 text-xs font-semibold text-text-2">Already paid before delivery</p>
                                            <div className="mt-2 grid grid-cols-2 gap-2">
                                                <label className="grid gap-1 px-2 text-xs text-text-3">Cash paid
                                                    <input type="number" min="0" step="0.01" value={prepaidCash} onChange={(event) => setPrepaidCash(event.target.value)} placeholder="0.00" className="field text-right" />
                                                </label>
                                                <label className="grid gap-1 px-2 text-xs text-text-3">Online paid
                                                    <input type="number" min="0" step="0.01" value={prepaidOnline} onChange={(event) => setPrepaidOnline(event.target.value)} placeholder="0.00" className="field text-right" />
                                                </label>
                                            </div>
                                            <p className="mt-2 px-2 text-xs text-text-3">Rider will collect {formatCurrency(Math.max(0, total - (toPaise(prepaidCash) + toPaise(prepaidOnline)) / 100))}</p>
                                            {paymentError && <p role="alert" className="mt-2 px-2 text-xs text-danger">{paymentError}</p>}
                                        </div>
                                    )}
                                </div>
                                </>
                                )}
                                <div className="mb-2 mt-2 flex items-center justify-between border-t border-border pt-3 text-lg font-bold">
                                    <span>Total</span>
                                    <span>{formatCurrency(total)}</span>
                                </div>
                                {orderType === "Delivery" && (
                                    <div className="mb-2 flex items-center justify-between gap-3 rounded-[10px] bg-surface-0 px-3 py-2">
                                        <span className="text-sm font-medium text-text-3">Save &amp; Print to</span>
                                        <div role="group" aria-label="Delivery print destination" className="grid grid-cols-2 rounded-[8px] bg-surface-1 p-1">
                                            {["kitchen", "cashier"].map((destination) => (
                                                <button
                                                    key={destination}
                                                    type="button"
                                                    aria-pressed={deliveryPrintDestination === destination}
                                                    onClick={() => setDeliveryPrintDestination(destination)}
                                                    className={`rounded-[6px] px-3 py-1 text-xs font-semibold capitalize transition-colors ${deliveryPrintDestination === destination ? "bg-accent text-ink" : "text-text-3 hover:text-text-1"}`}
                                                >
                                                    {destination}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                <div className="grid grid-cols-3 gap-2">
                                    <button type="button" onClick={() => void completeOrder("saved")} disabled={actionInProgress || !orderType || (cart.length === 0 && !isEditingExistingOrder)} className={`${ORDER_SCREEN_BUTTON_CLASS} transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${primaryAction === "save" ? "bg-accent text-ink hover:bg-accent-hover" : "bg-surface-2 text-text-1 hover:bg-surface-3"}`}>Save</button>
                                    <button type="button" onClick={() => void completeOrder("saved", orderType === "Delivery" ? deliveryPrintDestination : "cashier", "cashier")} disabled={actionInProgress || !canPrint || (cart.length === 0 && !isEditingExistingOrder)} className={`${ORDER_SCREEN_BUTTON_CLASS} transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${primaryAction === "bill" ? "bg-accent text-ink hover:bg-accent-hover" : "bg-surface-2 text-text-1 hover:bg-surface-3"}`}>Save &amp; Print Bill</button>
                                    <button type="button" onClick={() => void completeOrder("kot")} disabled={actionInProgress || !orderType || (cart.length === 0 && !isEditingExistingOrder)} className={`${ORDER_SCREEN_BUTTON_CLASS} bg-surface-2 text-text-1 transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40`}>KOT</button>
                                    <button type="button" onClick={() => void completeOrder("kot", "kitchen")} disabled={actionInProgress || !canPrint || (cart.length === 0 && !isEditingExistingOrder)} aria-label="KOT & Print Kitchen Ticket" title="KOT & Print Kitchen Ticket" className={`${ORDER_SCREEN_BUTTON_CLASS} transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${primaryAction === "kot" ? "bg-accent text-ink hover:bg-accent-hover" : "bg-surface-2 text-text-1 hover:bg-surface-3"}`}>Print KOT</button>
                                    <button type="button" onClick={holdCurrentOrder} disabled={actionInProgress || cart.length === 0} className={`${ORDER_SCREEN_BUTTON_CLASS} flex items-center justify-center gap-1 border-border-strong text-text-2 transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40`}>
                                        <FaClockRotateLeft className="size-3" />
                                        Hold order
                                    </button>
                                </div>
                                {(actionMessage || printError) && (
                                    <div className={`mt-2 rounded-[10px] px-3 py-2 text-sm ${printError || actionMessage ? "border border-border-danger bg-danger-soft text-danger-text" : "bg-success-soft text-success-text"}`} role={printError || actionMessage ? "alert" : "status"}>
                                        <p>{printError || actionMessage}</p>
                                        {printError && retryAction && (
                                            <button type="button" onClick={() => void retryAction()} disabled={actionInProgress} className="mt-2 rounded-[8px] bg-accent px-3 py-1.5 text-xs font-semibold text-ink disabled:opacity-50">Retry</button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </aside>
                    </div>
                </div>
            </div>

            <div
                ref={holdPanelRef}
                aria-hidden={!holdDrawerOpen}
                inert={!holdDrawerOpen}
                style={holdDrawerOrigin ? { transformOrigin: `${holdDrawerOrigin.x}px ${holdDrawerOrigin.y}px` } : undefined}
                className={`hold-panel fixed inset-y-0 right-0 z-50 w-full max-w-sm border-l border-border bg-surface-1 p-5 transition-[transform,opacity] duration-200 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${holdDrawerOpen ? "translate-x-0 scale-100 opacity-100" : "pointer-events-none translate-x-full scale-[0.96] opacity-0"}`}
            >
                <div className="flex items-center justify-between border-b border-border pb-4">
                    <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-text-3">Saved for later</p>
                        <h2 className="text-2xl font-semibold">Held Orders</h2>
                    </div>
                    <button type="button" onClick={() => setHoldDrawerOpen(false)} className="hold-panel-close min-h-11 min-w-11 rounded-full p-2 text-2xl text-text-3 transition-colors hover:bg-surface-2 hover:text-text-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label="Close held orders">&times;</button>
                </div>
                <div className="scrollbar-hide h-[calc(100%-5rem)] overflow-y-auto py-4">
                    {heldOrders.length === 0 ? (
                        <p className="hold-panel-empty py-10 text-center text-text-3">No held orders</p>
                    ) : (
                        <div className="space-y-3">
                            {heldOrders.map((heldOrder) => (
                                <div key={heldOrder.id} className="hold-panel-card rounded-[16px] bg-surface-raised p-4">
                                    <button type="button" onClick={() => restoreHeldOrder(heldOrder)} className="min-h-11 w-full text-left transition-colors hover:text-text-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold">{heldOrder.label}</span>
                                            <span className="text-sm">{formatCurrency(heldOrder.total)}</span>
                                        </div>
                                        <p className="mt-1 text-sm opacity-70">{heldOrder.cart.reduce((count, item) => count + item.quantity, 0)} items</p>
                                        <p className="mt-1 truncate text-sm text-text-3">
                                            {heldOrder.orderType === "Table" && `Table: ${heldOrder.orderDetails.tableNumber || "Not entered"}`}
                                            {(heldOrder.orderType === "Parcel" || heldOrder.orderType === "Takeaway") && `Name: ${heldOrder.orderDetails.customerName || "Not entered"}`}
                                            {heldOrder.orderType === "Delivery" && `Address: ${heldOrder.orderDetails.address || "Not entered"}`}
                                        </p>
                                    </button>
                                    <button type="button" onClick={() => discardHeldOrder(heldOrder.id)} className="hold-panel-discard mt-3 min-h-11 rounded-[10px] border border-border-strong px-3 py-1 text-xs font-medium text-text-3 transition-colors hover:border-border-danger hover:bg-danger hover:text-solid-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                                        Discard
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            <button type="button" onClick={() => setHoldDrawerOpen(false)} className={`fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 ${holdDrawerOpen ? "opacity-100" : "pointer-events-none opacity-0"}`} aria-label="Close held orders overlay" aria-hidden={!holdDrawerOpen} tabIndex={holdDrawerOpen ? 0 : -1} />
            {tableCollision && <div className="hold-modal fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="table-collision-title" className="w-full max-w-md rounded-[20px] border border-border bg-surface-1 p-5"><p className="text-sm uppercase tracking-[0.16em] text-warning">Table already occupied</p><h2 id="table-collision-title" className="mt-2 text-xl font-semibold">Table {tableCollision.orderDetails?.tableNumber} has a running order</h2><p className="mt-3 text-sm text-text-3">{cart.length === 0 ? "Add items before holding this order." : "This new order will be put on hold, and the existing table order will be opened for settlement."}</p><div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row"><button type="button" onClick={() => navigate("/Tables", { replace: true })} className="rounded-[10px] px-4 py-2 text-sm text-text-3 hover:bg-surface-2">No, return to Tables</button><button type="button" onClick={holdCollisionOrder} disabled={cart.length === 0} className="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-50">Hold order &amp; settle</button></div></section></div>}
            {noteModal && (
                <div className={`interaction-modal-scrim note-modal ${noteModalClosing ? "is-closing" : "is-open"}`} onAnimationEnd={finishNoteModalClose}>
                    <div ref={notePanelRef} className={`interaction-modal-panel w-full max-w-md rounded-[20px] border border-border bg-surface-1 p-5 ${noteModalClosing ? "is-closing" : "is-open"}`}>
                        <div className="mb-4 flex items-center justify-between">
                            <div>
                                <p className="text-sm uppercase tracking-[0.16em] text-text-3">{noteModal.type === "order" ? "Order note" : "Item note"}</p>
                                <h2 className="text-xl font-semibold">{noteModal.type === "order" ? "Note for the chef" : noteItem?.name}</h2>
                            </div>
                            <button type="button" onClick={closeNoteModal} className="min-h-11 min-w-11 rounded-full p-2 text-xl text-text-3 transition-colors hover:bg-surface-2 hover:text-text-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label="Close note">&times;</button>
                        </div>
                        <textarea
                            autoFocus
                            value={noteDraft}
                            onChange={(event) => setNoteDraft(event.target.value)}
                            placeholder={noteModal.type === "order" ? "Add instructions for the chef..." : "Add a note for this item..."}
                            rows="4"
                            className="w-full resize-none rounded-[12px] border border-border bg-surface-0 p-3 text-text-1 outline-none placeholder:text-subtle focus:border-border-accent"
                        />
                        <div className="mt-4 flex justify-end gap-2">
                            <button type="button" onClick={closeNoteModal} className="min-h-11 rounded-[12px] px-4 py-2 text-sm font-medium text-text-3 transition-colors hover:bg-surface-2 hover:text-text-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Cancel</button>
                            <button type="button" onClick={saveNote} className="min-h-11 rounded-[12px] bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Save note</button>
                        </div>
                    </div>
                </div>
            )}
            {variationItem && (
                <div className={`interaction-modal-scrim ${variationClosing ? "is-closing" : "is-open"}`} onAnimationEnd={finishVariationClose}>
                    <div ref={variationPanelRef} className={`interaction-modal-panel variation-modal w-full max-w-md rounded-[20px] border border-border bg-surface-1 p-5 ${variationClosing ? "is-closing" : "is-open"}`}>
                        <div className="mb-5 flex items-center justify-between">
                            <div>
                                <p className="text-sm uppercase tracking-[0.16em] text-text-3">Choose variation</p>
                                <h2 className="text-xl font-semibold">{variationItem.name}</h2>
                            </div>
                            <button type="button" onClick={closeVariationModal} className="variation-close min-h-11 min-w-11 rounded-full p-2 text-xl text-text-3 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label="Close variations">&times;</button>
                        </div>
                        <div className="grid gap-2">
                            {variationItem.variations.map((variation) => (
                                <button key={variation.name} type="button" onClick={() => { addToCart(variationItem, variation); closeVariationModal(); }} className="variation-option min-h-11 flex items-center justify-between rounded-[12px] bg-surface-2 px-4 py-3 text-left transition-colors hover:bg-accent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                                    <span className="font-medium">{variation.name}</span>
                                    <span>{formatCurrency(variation.price)}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
            {pastePreviewOpen && pasteOrders[pasteOrderIndex] && (
                <PasteOrderPreview
                    order={pasteOrders[pasteOrderIndex]}
                    orderNumber={pasteOrderIndex + 1}
                    orderCount={pasteOrders.length}
                    menuOptions={pasteMenuOptions}
                    formatCurrency={formatCurrency}
                    onChange={(updatedOrder) => setPasteOrders((orders) => orders.map((order, index) => index === pasteOrderIndex ? updatedOrder : order))}
                    onAddToBill={addPastedOrderToBill}
                    onCancel={cancelPasteOrders}
                />
            )}
        </main>
    );
};

export default NewOrder;
