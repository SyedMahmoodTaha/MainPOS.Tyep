import { test, expect, _electron as electron } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("first-run app opens with a temporary data folder", async () => {
  const tempData = fs.mkdtempSync(path.join(os.tmpdir(), "tyep-e2e-"));
  const executablePath = process.env.TYEP_INSTALLED_EXE;
  const app = await electron.launch({
    ...(executablePath ? { executablePath, args: [] } : { args: ["."] }),
    env: {
      ...process.env,
      TYEP_USER_DATA: tempData,
      ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    },
  });
  try {
    const window = await app.firstWindow();
    await window.waitForLoadState("domcontentloaded");
    await expect(window.locator("body")).toContainText(/Tyep|Create|Sign|Admin/i);
    expect(fs.existsSync(tempData)).toBe(true);
  } finally {
    await app.close();
    fs.rmSync(tempData, { recursive: true, force: true });
  }
});
