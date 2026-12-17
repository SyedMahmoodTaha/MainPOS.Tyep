import { describe, expect, it } from "vitest";
import {
  createBillTemplate,
  defaultBillTemplates,
  normalizeBillTemplate,
  normalizeBillTemplates,
} from "../../src/utils/billTemplates.js";

describe("two-layout migration", () => {
  it("starts with exactly the two supported layouts", () => {
    expect(defaultBillTemplates.map((template) => template.layout)).toEqual(["lassi-shop", "kot"]);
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
    expect(migrated[1].name).not.toBe("Kitchen KOT 58mm");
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
        { id: "text", type: "text", text: "Name" },
        { id: "divider", type: "divider", text: "" },
        { id: "unknown", type: "unknown" },
      ],
    });
    expect(template.customElements).toHaveLength(3);
    expect(template.leftPaddingMm).toBeGreaterThanOrEqual(4);
  });
});
