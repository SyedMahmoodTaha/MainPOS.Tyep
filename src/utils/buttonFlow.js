export const getButtonFlowAction = ({
    button,
    orderExists = false,
    cartChanged = false,
    printSucceeded = false,
    printCashierToKitchen = false,
} = {}) => {
    if (button === "save") return { print: null, markKotSent: false };
    if (button === "kot") return { print: null, markKotSent: true };
    if (button === "save-and-print") {
        return {
            print: "cashier",
            markKotSent: false,
            printOnly: "full",
            savedDespitePrintFailure: !printSucceeded,
        };
    }
    if (button === "kot-and-print") {
        return {
            print: printCashierToKitchen ? "cashier" : "kitchen",
            markKotSent: printSucceeded,
            printOnly: orderExists && cartChanged ? "changed" : (orderExists ? "none" : "full"),
            savedDespitePrintFailure: false,
        };
    }
    return { print: null, markKotSent: false };
};
