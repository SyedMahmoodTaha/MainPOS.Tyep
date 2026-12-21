# Tyep POS Owner Guide

## Back Up Both PCs

Do these steps on the **Host PC and Client PC separately**, before installing:

1. Close Tyep POS and confirm it is no longer running.
2. Press **Windows + R**, enter `%APPDATA%\Tyep POS`, and press **Enter**.
3. Go up one folder to `%APPDATA%`.
4. Copy the entire `Tyep POS` folder to a separate USB drive or other safe location. Name the copy `HOST-YYYY-MM-DD` or `CLIENT-YYYY-MM-DD`.
5. Confirm the backup contains `tyep.sqlite` and the other files before installing. Do not delete either backup.

## Download and Install a Windows Test Build

The Windows test installer is built separately, so it may be present even when a test gate failed. An artifact existing does **not** mean it is safe to use as a release.

1. Open the repository on GitHub and select **Actions**.
2. Select **windows-test-build** in the workflow list.
3. Open the newest run for the branch you are testing. Check the **build-installer**, tests, coverage, mutation, long-test, and packaged-app smoke job results. Do not treat a failed or incomplete run as a pass.
4. In **Artifacts**, select **Tyep-Setup-test**. GitHub downloads a ZIP file, even if a separate test gate failed.
5. Extract the ZIP, then double-click `Tyep Setup 2.3.4.exe` (the version in the filename may differ).
6. If Windows SmartScreen appears, verify the downloaded file came from this repository's Actions artifact before choosing **More info** and **Run anyway**.
7. Install on the Host PC first. Do not install on the Client until the Host is confirmed working.
8. Leave `%APPDATA%\Tyep POS` and the backups untouched. The installer should update the application, not replace the POS data folder.
9. Open Tyep POS, confirm the existing login and orders, then run the real HL300 checks in [HARDWARE-CHECKLIST.md](./HARDWARE-CHECKLIST.md).
10. Send the owner the completed checklist, result, and photos of representative receipts. Do not create a release tag before owner acceptance.

**Important:** The full host-only client conversion was dropped from active scope, so client mode is not certified as a thin client. Bill and KOT numbers are generated in each PC's own browser storage; two PCs can therefore issue duplicate numbers. Do not use both PCs to create orders at the same time until this is fixed or the owner explicitly accepts that limitation. The HL300 hardware test and pilot/UAT acceptance are also still required before release.

## Record Owner Sign-off

After the physical HL300 test and the pilot/UAT are accepted, update `OWNER-SIGNOFF.json`:

1. Change each completed area's `status` to `DONE`.
2. Fill in `completedBy`, `completedAt` using an ISO date, and `evidence` with the checklist or evidence location.
3. Keep an area as `OWNER ACTION REQUIRED` until its checks actually pass. The release workflow blocks unless both L and X have complete sign-off records.

## Run Tests

1. Open the Tyep project in VS Code.
2. Open the terminal.
3. Run `npm run test:quick`.
4. Before release, run `npm run test:all`.
5. Run `npm run test:long`.
6. To run just one area, use `npm run test:area -- <letter>` (for example `npm run test:area -- C`). Its recorded counts are saved in `test-results/areas/`.
7. `INCOMPLETE` means some acceptance areas have not run. It is not a pass.
8. Automated CI is not evidence that the HL300 or live pilot passed.

## Test a Printer

1. Open **Settings**.
2. Select the **Kitchen** printer or network printer.
3. Select the **Cashier** printer or network printer.
4. Set **Dots per line** to match the printer: normally 576 for 80 mm, 512 for a narrower 80 mm model, or 384 for 58 mm.
5. Leave **Print method** on **Direct (recommended)** unless advanced testing requires Windows driver.
6. Press **Save printer settings**.
7. Press **Print test sheet** and compare the black bar, gradient, logo, text, ruler, and frame with the saved picture from **Open last printed bill picture**.
8. Press **Print test bill** for the cashier printer and **Print test KOT** for the kitchen printer.
9. If a print fails, press **Retry print** after checking the printer is powered on and has paper.

## Backup Restore

1. Close Tyep on the PC.
2. Press **Windows + R**, type `%APPDATA%`, and press **Enter**.
3. Rename the current `Tyep POS` folder to `Tyep POS - failed test`.
4. Copy the matching Host or Client backup into `%APPDATA%` and rename it exactly `Tyep POS`.
5. Open Tyep and confirm the orders, users, and printer settings.

## Update

1. Update the Host and Client only after the GitHub Release is complete.
2. Install the Setup on the Host first.
3. Confirm login, orders and printer output.
4. Install the same Setup on the Client.
5. Confirm the Client connects to the Host.
6. If an old build is needed, install the previous Setup from GitHub Releases and restore the matching backup.
