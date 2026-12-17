import { describe, expect, it } from "vitest";
import { defaultBillTemplates, normalizeBillTemplates } from "../../src/utils/billTemplates.js";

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
});
