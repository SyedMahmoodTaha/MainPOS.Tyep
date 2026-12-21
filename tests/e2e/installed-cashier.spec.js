import { test, expect, _electron as electron } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("installed app completes 2000 cashier orders through the UI and fake printers", async () => {
  const executablePath = process.env.TYEP_INSTALLED_EXE;
  test.skip(!executablePath, "The installed-app robot runs only on Windows CI.");
  test.setTimeout(60 * 60 * 1000);

  const tempData = fs.mkdtempSync(path.join(os.tmpdir(), "tyep-robot-"));
  const expectedOrders = 2000;
  const app = await electron.launch({
    executablePath,
    args: [],
    env: {
      ...process.env,
      CI: "true",
      TYEP_FAKE_PRINTERS: "1",
      TYEP_USER_DATA: tempData,
    },
  });

  try {
    const window = await app.firstWindow();
    await window.waitForLoadState("domcontentloaded");
    await window.getByLabel("Your name").fill("Robot Cashier");
    await window.getByLabel("Admin username").fill("robot-admin");
    await window.getByLabel("Password", { exact: true }).fill("Robot-POS-Password-123");
    await window.getByLabel("Confirm password").fill("Robot-POS-Password-123");
    await window.getByRole("button", { name: "Create Admin account" }).click();
    await window.getByRole("link", { name: /New Order/ }).click();
    await window.getByRole("button", { name: "All", exact: true }).click();

    const menuItems = window.locator("button:has(h3)");
    await expect(menuItems.first()).toBeVisible();
    const menuItemCount = await menuItems.count();
    expect(menuItemCount).toBeGreaterThan(0);

    const saveAndPrintButton = window.getByRole("button", { name: "Save & Print Bill" });
    for (let orderIndex = 0; orderIndex < expectedOrders; orderIndex += 1) {
      await window.getByRole("button", { name: "Takeaway", exact: true }).click();
      await menuItems.nth(orderIndex % menuItemCount).click();
      const firstVariation = window.locator(".variation-option").first();
      if (await firstVariation.isVisible()) await firstVariation.click();
      await expect(saveAndPrintButton).toBeEnabled();
      await saveAndPrintButton.click();
      await expect(window.getByRole("button", { name: "Takeaway", exact: true })).toBeVisible();
    }

    const spoolDirectory = path.join(tempData, "fake-printer-spool");
    const capturedPrints = fs.readdirSync(spoolDirectory).filter((file) => file.endsWith(".json"));
    expect(capturedPrints).toHaveLength(expectedOrders);
    const capturedOrder = JSON.parse(fs.readFileSync(path.join(spoolDirectory, capturedPrints[0]), "utf8"));
    expect(capturedOrder.destination).toBe("cashier");
    expect(capturedOrder.order.cart.length).toBeGreaterThan(0);
    expect(capturedOrder.html).toContain("<");
    fs.mkdirSync(path.join(process.cwd(), "test-results"), { recursive: true });
    fs.writeFileSync(
      path.join(process.cwd(), "test-results", "robot-cashier-result.json"),
      JSON.stringify({ completedTransactions: capturedPrints.length }),
    );
  } finally {
    await app.close();
    fs.rmSync(tempData, { recursive: true, force: true });
  }
});
