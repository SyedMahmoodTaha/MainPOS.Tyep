import { describe, expect, it, vi } from "vitest";
import {
  BILL_TEMPLATES_STORAGE_KEY,
  createBillTemplate,
  defaultBillTemplates,
  normalizeBillTemplate,
  normalizeBillTemplates,
  normalizeBillTemplateSelection,
  readLocalBillTemplates,
  saveLocalBillTemplates,
} from "../../src/utils/billTemplates.js";

describe("two-layout migration", () => {
  it("starts with exactly the two supported layouts", () => {
    expect(defaultBillTemplates.map((template) => template.layout)).toEqual(["lassi-shop", "kot"]);
  });

  it("applies the canonical defaults when creating a cashier template", () => {
    const template = createBillTemplate({ id: "custom", name: "Custom cashier", layout: "lassi-shop" });

    expect(template).toMatchObject({
      id: "custom",
      name: "Custom cashier",
      layout: "lassi-shop",
      paperWidthVersion: 1,
      paperWidth: 80,
      alignment: "center",
      fontFamily: "verdana",
      fontSize: 14,
      horizontalPaddingMm: 4,
      leftPaddingMm: 4,
      rightPaddingMm: 4,
      topPaddingMm: 3,
      bottomPaddingMm: 8,
      kotBottomFeedLines: 0,
      contentPadding: 8,
      lineHeight: 1.35,
      rowSpacing: 4,
      cellPadding: 4,
      itemNameWidth: 54,
      quantityWidth: 16,
      dividerStyle: "dashed",
      titleText: "",
      titleSize: 16,
      thermalRightMargin: 2,
      businessName: "Lassi Shop",
      businessNameSize: 19,
      tagline: "Chill the Desi Way!",
      headerPhoneNumber: "9611648843",
      fssaiNumber: "",
      fssaiText: "",
      gstNumber: "",
      companyName: "Yusmira Enterprises",
      footerPhone: "9611648843",
      totalSize: 17,
      boldTotal: true,
      logoDataUrl: "",
      footerText: "Thank you for visiting us",
      headerText: "",
      fields: Object.fromEntries([
        "logo", "businessName", "tagline", "fssai", "gst", "items", "itemPrice",
        "dateTime", "billNumber", "billType", "cashierName", "customerName", "phone",
        "address", "tableNumber", "deliveryCharges", "parcelCharges", "subtotal",
        "total", "discount", "note", "footer", "companyName", "footerPhone",
      ].map((key) => [key, true])),
      dividers: [],
      customElements: [],
    });
  });

  it("renames the built-in cashier layout without changing its saved ID or custom name", () => {
    const [renamedDefault] = normalizeBillTemplates([
      { id: "classic", name: "Photo-style cashier bill", layout: "lassi-shop" },
    ]);
    const [customName] = normalizeBillTemplates([
      { id: "classic", name: "My custom bill", layout: "lassi-shop" },
    ]);

    expect(renamedDefault).toMatchObject({ id: "classic", name: "Full Bill" });
    expect(customName).toMatchObject({ id: "classic", name: "My custom bill" });
  });

  it("keeps the saved cashier and KOT selections independent", () => {
    const templates = normalizeBillTemplates(defaultBillTemplates);

    expect(normalizeBillTemplateSelection({
      cashier: "classic",
      kitchen: "kitchen-compact",
    }, templates)).toEqual({
      cashier: "classic",
      kitchen: "kitchen-compact",
    });
  });

  it("drops minimal and customer templates and keeps edits on the two remaining templates", () => {
    const migrated = normalizeBillTemplates([
      {
        id: "classic",
        name: "My cashier",
        layout: "lassi-shop",
        paperWidth: 80,
        leftPaddingMm: 5,
        rightPaddingMm: 6,
        tagline: "My shop",
      },
      { id: "minimal", name: "Old minimal", layout: "minimal", paperWidth: 80 },
      { id: "customer", name: "Old customer", layout: "customer", paperWidth: 80 },
      {
        id: "kitchen-compact",
        name: "My KOT",
        layout: "kot",
        paperWidth: 80,
        kotTemplateVersion: 3,
        paperWidthVersion: 1,
        horizontalPaddingMm: 7,
      },
    ]);

    expect(migrated).toHaveLength(2);
    expect(migrated.map((template) => template.layout)).toEqual(["lassi-shop", "kot"]);
    expect(migrated[0].name).toBe("My cashier");
    expect(migrated[0].leftPaddingMm).toBe(5);
    expect(migrated[0].rightPaddingMm).toBe(6);
    expect(migrated[0].tagline).toBe("My shop");
    expect(migrated[1].name).toBe("My KOT");
  });

  it("is repeatable and never brings removed layouts back", () => {
    const first = normalizeBillTemplates([
      { id: "minimal", layout: "minimal" },
      { id: "customer", layout: "customer" },
    ]);
    const second = normalizeBillTemplates(first);
    expect(first.map((template) => template.layout)).toEqual(["lassi-shop", "kot"]);
    expect(second).toEqual(first);
  });

  it("turns corrupt padding strings into safe numeric padding", () => {
    const [cashier] = normalizeBillTemplates([
      { id: "classic", layout: "", leftPaddingMm: "bad", rightPaddingMm: "bad" },
    ]);
    expect(Number.isFinite(cashier.leftPaddingMm)).toBe(true);
    expect(Number.isFinite(cashier.rightPaddingMm)).toBe(true);
  });

  it("migrates a legacy KOT and preserves its explicit edits", () => {
    const migrated = normalizeBillTemplates([
      {
        id: "kitchen-compact",
        layout: "kot",
        kotTemplateVersion: 2,
        paperWidthVersion: 0,
        name: "Kitchen KOT 58mm",
        horizontalPaddingMm: 3,
        fontSize: 14,
        fieldLabels: { billNumber: "Ticket" },
      },
    ]);
    expect(migrated).toHaveLength(2);
    expect(migrated[1].layout).toBe("kot");
    expect(migrated[1].kotTemplateVersion).toBe(3);
    expect(migrated[1].paperWidth).toBe(80);
    expect(migrated[1]).toMatchObject({
      name: "Kitchen KOT 80mm",
      contentPadding: 12,
      horizontalPaddingMm: 8,
      kotBottomFeedLines: 2,
      thermalRightMargin: 3,
    });
  });

  it("applies every legacy KOT default when the old record omits the setting", () => {
    const [, migrated] = normalizeBillTemplates([
      { id: "classic", layout: "lassi-shop" },
      { id: "kitchen-compact", layout: "kot", kotTemplateVersion: 2 },
    ]);

    expect(migrated).toMatchObject({
      name: "Kitchen KOT 80mm",
      businessName: "Lassi Shop",
      fontSize: 14,
      titleSize: 16,
      lineHeight: 1.35,
      contentPadding: 12,
      rowSpacing: 4,
      cellPadding: 4,
      itemNameWidth: 54,
      quantityWidth: 16,
      thermalRightMargin: 3,
      horizontalPaddingMm: 8,
      kotBottomFeedLines: 2,
      businessNameSize: 14,
      totalSize: 17,
      dividers: defaultBillTemplates[1].dividers,
      kotTemplateVersion: 3,
    });
    expect(migrated.fieldOrder.slice(0, defaultBillTemplates[1].fieldOrder.length))
      .toEqual(defaultBillTemplates[1].fieldOrder);
  });

  it("upgrades legacy KOT defaults and replaces the old default field order", () => {
    const oldOrder = ["dateTime", "billNumber", "billType", "customerName", "tableNumber", "divider:kot-biller", "businessName", "divider:kot-items", "items", "divider:kot-notes", "note"];
    const migrated = normalizeBillTemplates([{
      id: "kitchen-compact",
      layout: "kot",
      name: "Custom KOT",
      businessName: "Custom Biller",
      kotTemplateVersion: 2,
      paperWidthVersion: 0,
      fieldOrder: oldOrder,
      fields: { note: false },
      fieldLabels: { billNumber: "Ticket" },
      fontSize: 14,
      titleSize: 16,
      lineHeight: 1.35,
      contentPadding: 8,
      rowSpacing: 4,
      cellPadding: 4,
      itemNameWidth: 54,
      quantityWidth: 16,
      thermalRightMargin: 2,
      horizontalPaddingMm: 3,
      kotBottomFeedLines: 0,
      businessNameSize: 14,
      totalSize: 17,
    }])[1];

    expect(migrated).toMatchObject({
      kotTemplateVersion: 3,
      paperWidth: 80,
      name: "Custom KOT",
      businessName: "Custom Biller",
      fontSize: 14,
      titleSize: 16,
      lineHeight: 1.35,
      contentPadding: 12,
      rowSpacing: 4,
      cellPadding: 4,
      itemNameWidth: 54,
      quantityWidth: 16,
      thermalRightMargin: 3,
      horizontalPaddingMm: 8,
      kotBottomFeedLines: 2,
      businessNameSize: 14,
      totalSize: 17,
    });
    expect(migrated.fieldOrder.slice(0, defaultBillTemplates[1].fieldOrder.length))
      .toEqual(defaultBillTemplates[1].fieldOrder);
    expect(migrated.fields).toMatchObject({
      logo: false,
      businessName: true,
      note: false,
    });
    expect(migrated.fieldLabels).toMatchObject({ billNumber: "Ticket", item: "Item" });
  });

  it("keeps the first supported cashier and KOT template and their saved widths", () => {
    const [cashier, kot] = normalizeBillTemplates([
      { id: "cashier-first", layout: "lassi-shop", name: "First cashier", paperWidth: 58, paperWidthVersion: 1 },
      { id: "cashier-second", layout: "lassi-shop", name: "Second cashier", paperWidth: 80, paperWidthVersion: 1 },
      { id: "kot-first", layout: "kot", name: "First KOT", paperWidth: 58, paperWidthVersion: 1, kotTemplateVersion: 3 },
      { id: "kot-second", layout: "kot", name: "Second KOT", paperWidth: 80, paperWidthVersion: 1, kotTemplateVersion: 3 },
    ]);

    expect(cashier).toMatchObject({ name: "First cashier", paperWidth: 58 });
    expect(kot).toMatchObject({ name: "First KOT", paperWidth: 58 });
  });

  it("uses 80mm when a legacy template has no saved paper-width version", () => {
    const [cashier] = normalizeBillTemplates([
      { id: "cashier", layout: "lassi-shop", name: "Legacy width", paperWidth: 58 },
    ]);
    expect(cashier).toMatchObject({ name: "Legacy width", paperWidth: 80, paperWidthVersion: 1 });
  });

  it("ignores invalid entries before selecting the first valid cashier template", () => {
    const [cashier] = normalizeBillTemplates([
      null,
      "invalid",
      { id: "custom-cashier", layout: "lassi-shop", name: "Preserved cashier" },
    ]);
    expect(cashier.name).toBe("Preserved cashier");
  });

  it("recognizes the kitchen template id when an old record has no layout", () => {
    const [, kot] = normalizeBillTemplates([
      { id: "classic", layout: "lassi-shop", name: "Cashier" },
      { id: "kitchen-compact", name: "Legacy KOT", kotTemplateVersion: 3, paperWidthVersion: 1 },
    ]);
    expect(kot).toMatchObject({ id: "kitchen-compact", name: "Legacy KOT", layout: "kot" });
  });

  it("recognizes a classic cashier id even when an obsolete layout name remains", () => {
    const [cashier] = normalizeBillTemplates([
      { id: "classic", name: "Legacy cashier", layout: "minimal" },
    ]);

    expect(cashier).toMatchObject({ id: "classic", name: "Legacy cashier", layout: "lassi-shop" });
  });

  it("does not apply legacy defaults to a current-version KOT", () => {
    const [, kot] = normalizeBillTemplates([
      { id: "classic", layout: "lassi-shop" },
      {
        id: "kitchen-compact",
        layout: "kot",
        name: "Current KOT",
        kotTemplateVersion: 3,
        paperWidthVersion: 1,
        paperWidth: 58,
        contentPadding: 8,
        horizontalPaddingMm: 3,
      },
    ]);
    expect(kot).toMatchObject({
      name: "Current KOT",
      paperWidth: 58,
      contentPadding: 8,
      horizontalPaddingMm: 3,
    });
  });

  it("preserves a custom KOT field order and ignores legacy version numbers on other layouts", () => {
    const customOrder = ["items", "billNumber", "dateTime"];
    const [cashier, kot] = normalizeBillTemplates([
      { id: "classic", layout: "lassi-shop" },
      {
        id: "kitchen-compact",
        layout: "kot",
        name: "Custom order",
        kotTemplateVersion: 2,
        paperWidthVersion: 1,
        fieldOrder: customOrder,
        dividers: [{ id: "custom", label: "Custom section" }],
      },
      {
        id: "other-kot",
        layout: "kot",
        name: "Not a legacy KOT id",
        kotTemplateVersion: 1,
        paperWidthVersion: 1,
        contentPadding: 8,
      },
    ]);

    expect(kot.name).toBe("Custom order");
    expect(kot.fieldOrder.slice(0, customOrder.length)).toEqual(customOrder);
    expect(kot.dividers).toEqual([{ id: "custom", label: "Custom section" }]);
    expect(cashier.layout).toBe("lassi-shop");

    const [, otherKot] = normalizeBillTemplates([
      { id: "classic", layout: "lassi-shop" },
      {
        id: "other-kot",
        layout: "kot",
        name: "Not a legacy KOT id",
        kotTemplateVersion: 1,
        paperWidthVersion: 1,
        contentPadding: 8,
      },
    ]);
    expect(otherKot.contentPadding).toBe(8);
  });

  it("normalizes legacy FSSAI, classic layout aliases and missing fields", () => {
    const classic = normalizeBillTemplate({
      id: "classic",
      layout: "classic",
      footerText: "Thank you for visiting us",
      fssaiText: "FSSAI: 1234",
      horizontalPaddingMm: 0,
      leftPaddingMm: 0,
      rightPaddingMm: 0,
      topPaddingMm: -1,
      bottomPaddingMm: 99,
      fieldOrder: ["logo", "items"],
    });
    expect(classic.layout).toBe("lassi-shop");
    expect(classic.fssaiNumber).toBe("1234");
    expect(classic.leftPaddingMm).toBeGreaterThanOrEqual(4);
    expect(classic.rightPaddingMm).toBeGreaterThanOrEqual(4);
    expect(classic.bottomPaddingMm).toBe(10);

    const blank = normalizeBillTemplate({ id: "kitchen-compact", layout: "kot", fields: null });
    expect(blank.layout).toBe("kot");
    expect(blank.paperWidth).toBe(80);
  });

  it("creates and normalizes custom template elements safely", () => {
    const template = createBillTemplate({
      id: "classic",
      layout: "lassi-shop",
      customElements: [
        { id: "logo", type: "logo" },
        { id: "field", type: "field", field: "invalid", alignment: "diagonal", fontSize: "bad", width: 0, bold: false },
        { id: "text", type: "text", text: "Name", alignment: "right", fontSize: 32, width: 25 },
        { id: "divider", type: "divider", text: "" },
        { id: "unknown", type: "unknown" },
      ],
    });
    expect(template.customElements).toHaveLength(4);
    expect(template.customElements[1]).toMatchObject({
      field: "items",
      alignment: "left",
      fontSize: 14,
      width: 100,
      bold: false,
    });
    expect(template.customElements[2]).toMatchObject({ alignment: "right", fontSize: 32, width: 25 });
    expect(template.leftPaddingMm).toBeGreaterThanOrEqual(4);
  });

  it("keeps explicitly customized KOT migration values and field order", () => {
    const oldOrder = ["dateTime", "billNumber", "billType", "customerName", "tableNumber", "divider:kot-biller", "businessName", "divider:kot-items", "items", "divider:kot-notes", "note"];
    const migrated = normalizeBillTemplates([{
      id: "kitchen-compact",
      kotTemplateVersion: 1,
      paperWidthVersion: 1,
      fieldOrder: oldOrder,
      fontSize: 12,
      titleSize: 18,
      lineHeight: 1.5,
      contentPadding: 7,
      rowSpacing: 8,
      cellPadding: 6,
      itemNameWidth: 60,
      quantityWidth: 20,
      thermalRightMargin: 1,
      horizontalPaddingMm: 5,
      kotBottomFeedLines: 5,
      businessNameSize: 16,
      totalSize: 19,
    }]);
    expect(migrated[1]).toMatchObject({
      fontSize: 12,
      titleSize: 18,
      lineHeight: 1.5,
      contentPadding: 7,
      rowSpacing: 8,
      cellPadding: 6,
      itemNameWidth: 60,
      quantityWidth: 20,
      thermalRightMargin: 1,
      horizontalPaddingMm: 5,
      kotBottomFeedLines: 5,
      businessNameSize: 16,
      totalSize: 19,
    });
    expect(migrated[1].fieldOrder).toContain("divider:kot-customer");
  });

  it("skips invalid templates and returns defaults for empty or non-array input", () => {
    expect(normalizeBillTemplates(null).map(({ layout }) => layout)).toEqual(["lassi-shop", "kot"]);
    expect(normalizeBillTemplates([]).map(({ layout }) => layout)).toEqual(["lassi-shop", "kot"]);
    const result = normalizeBillTemplates([null, "invalid", { id: "ignored", layout: "minimal" }]);
    expect(result.map(({ layout }) => layout)).toEqual(["lassi-shop", "kot"]);
  });

  it("reads defaults from malformed storage and writes normalized saved templates", () => {
    const originalStorage = globalThis.localStorage;
    const values = new Map([[BILL_TEMPLATES_STORAGE_KEY, "{broken"]]);
    globalThis.localStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
    };
    try {
      expect(readLocalBillTemplates()).toEqual(defaultBillTemplates);
      const saved = saveLocalBillTemplates([{ id: "classic", layout: "lassi-shop" }]);
      expect(values.has(BILL_TEMPLATES_STORAGE_KEY)).toBe(true);
      expect(JSON.parse(values.get(BILL_TEMPLATES_STORAGE_KEY))).toEqual(saved);
      expect(saved).toHaveLength(2);
    } finally {
      globalThis.localStorage = originalStorage;
    }
  });

  it("falls back when browser storage access throws", () => {
    const originalStorage = globalThis.localStorage;
    globalThis.localStorage = { getItem: vi.fn(() => { throw new Error("storage unavailable"); }) };
    try {
      expect(readLocalBillTemplates()).toEqual(defaultBillTemplates);
    } finally {
      globalThis.localStorage = originalStorage;
    }
  });
});
